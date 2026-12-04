import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { InternalSqlRunner } from '../../apps/console/src/internal-os/InternalOsDb.ts';
import {
  ensureInternalOsSchema,
  resetInternalOsSchemaCacheForTests,
} from '../../apps/console/src/internal-os/InternalOsSchemaBootstrap.ts';
import { handleInternalOsRequest } from '../../apps/console/src/internal-os/internalOsHandler.ts';
import { CrmRepository } from '../../apps/console/src/crm/CrmRepository.ts';
import { ClientsRepository } from '../../apps/console/src/clients/ClientsRepository.ts';
import { ProjectsRepository } from '../../apps/console/src/projects/ProjectsRepository.ts';
import { MeetingsRepository } from '../../apps/console/src/meetings/MeetingsRepository.ts';
import { FinanceRepository, fromCents, toCents } from '../../apps/console/src/finance/FinanceRepository.ts';
import { OverviewRepository } from '../../apps/console/src/overview/OverviewRepository.ts';
import { SettingsRepository } from '../../apps/console/src/settings/SettingsRepository.ts';

const ROOT = process.cwd();

function createPGliteInternalRunner(db: PGlite): InternalSqlRunner {
  return {
    async query(sqlText: string, params: unknown[] = []) {
      const result = await db.query<Record<string, unknown>>(sqlText, params);
      return result.rows;
    },
  };
}

async function setupFullTestDb(): Promise<{ db: PGlite; sql: InternalSqlRunner }> {
  resetInternalOsSchemaCacheForTests();
  const db = new PGlite();
  const sql = createPGliteInternalRunner(db);
  // Load Observatory base tables so public.observatory_admin_users & observatory_services exist
  await db.exec(
    fs.readFileSync(path.join(ROOT, 'apps/console/database/migrations/001_observatory_init.sql'), 'utf8')
  );
  await db.exec(
    fs.readFileSync(path.join(ROOT, 'apps/console/database/migrations/002_observatory_admin_users.sql'), 'utf8')
  );
  await db.exec(
    fs.readFileSync(path.join(ROOT, 'apps/console/database/migrations/003_observatory_multi_admin.sql'), 'utf8')
  );
  await db.query(
    `INSERT INTO public.observatory_admin_users (username, email, password_hash)
     VALUES ('owner@yesode.com', 'owner@yesode.com', 'hash1'),
            ('viewer@yesode.com', 'viewer@yesode.com', 'hash2')`
  );

  // Execute all 101..108 SQL files idempotently
  const sqlDir = path.join(ROOT, 'apps/console/database/internal-os');
  for (const file of fs.readdirSync(sqlDir).sort()) {
    if (file.endsWith('.sql')) {
      await db.exec(fs.readFileSync(path.join(sqlDir, file), 'utf8'));
    }
  }
  await ensureInternalOsSchema(sql);
  return { db, sql };
}

test('Phase 3 E2E (Postgres): Lead -> Opportunity -> Client -> Project -> Meeting -> Finance -> Overview', async () => {
  const { db, sql } = await setupFullTestDb();
  try {
    const actor = { id: 1, email: 'owner@yesode.com' };
    const crm = new CrmRepository(sql);
    const clients = new ClientsRepository(sql);
    const projects = new ProjectsRepository(sql);
    const meetings = new MeetingsRepository(sql);
    const finance = new FinanceRepository(sql);
    const overview = new OverviewRepository(sql);

    // 1. Lead ingestion idempotency + email failure resilience
    const firstIngest = await crm.ingestLeadIdempotent({
      idempotencyKey: 'lead-retry-key-001',
      name: 'Maria Silva',
      email: 'maria@acme.com',
      companyName: 'Acme Corp',
      source: 'site_form',
    });
    assert.equal(firstIngest.deduplicated, false);

    const retryIngest = await crm.ingestLeadIdempotent({
      idempotencyKey: 'lead-retry-key-001',
      name: 'Maria Silva',
      email: 'maria@acme.com',
      companyName: 'Acme Corp',
      source: 'site_form',
    });
    assert.equal(retryIngest.deduplicated, true);
    assert.equal(retryIngest.lead.id, firstIngest.lead.id);

    await crm.markLeadEmailDelivery(firstIngest.lead.id, 'failed', 'Resend timeout');
    const leads = await crm.listLeads({});
    assert.equal(leads.total, 1);
    assert.equal(leads.items[0].emailDeliveryStatus, 'failed');

    // 2. Opportunity creation + stage audit history
    const opp = await crm.createOpportunity(
      {
        companyId: firstIngest.lead.companyId!,
        primaryContactId: firstIngest.lead.contactId,
        sourceLeadId: firstIngest.lead.id,
        title: 'Plataforma B2B Acme',
        estimatedValue: '25000.50',
        currency: 'BRL',
        nextAction: 'Enviar proposta',
      },
      actor
    );
    await crm.moveOpportunityStage(opp.id, { toStage: 'proposal_sent', note: 'Enviada' }, actor);
    const history = await crm.getOpportunityHistory(opp.id);
    assert.equal(history.length, 2);
    assert.equal(history[0].toStage, 'proposal_sent');

    // 3. Idempotent conversion to Client + Project
    const conv1 = await clients.convertWonOpportunityToClient(
      { opportunityId: opp.id, createProject: true, projectName: 'Projeto Acme v1' },
      actor
    );
    assert.equal(conv1.alreadyConverted, false);
    assert.ok(conv1.projectId);

    const conv2 = await clients.convertWonOpportunityToClient(
      { opportunityId: opp.id, createProject: true },
      actor
    );
    assert.equal(conv2.alreadyConverted, true);
    assert.equal(conv2.contractId, conv1.contractId);

    // 4. Meeting -> Follow-up Task
    const meeting = await meetings.createMeeting(
      {
        title: 'Kickoff Acme',
        scheduledAt: '2026-12-10T14:00:00Z',
        companyId: conv1.companyId,
        opportunityId: opp.id,
        projectId: conv1.projectId,
      },
      actor
    );
    const followup = await meetings.convertFollowupToTask(
      meeting.id,
      { title: 'Configurar ambiente staging', dueDate: '2020-01-01' },
      actor
    );
    assert.ok(followup.taskId > 0);
    const overdueTasks = await projects.listTasks({ onlyOverdue: true });
    assert.equal(overdueTasks.total, 1);

    // 5. Finance: exact decimal arithmetic, partial settlement & reversal
    assert.equal(fromCents(toCents('1000.10') + toCents('2000.20')), '3000.30');

    const rec = await finance.createReceivable(
      {
        companyId: conv1.companyId,
        projectId: conv1.projectId,
        description: 'Parcela 1/2',
        expectedAmount: '1000.00',
        dueDate: '2026-12-20',
      },
      actor
    );
    const partial = await finance.settleReceivable(rec.id, { accountId: 1, amount: '400.00' }, actor);
    assert.equal(partial.newStatus, 'partial');
    assert.equal(partial.receivedAmount, '400.00');

    await finance.reverseTransaction(partial.transactionId, 'Estorno teste', actor);
    const afterRev = await finance.listReceivables({});
    assert.equal(afterRev.items[0].receivedAmount, '0.00');
    assert.equal(afterRev.items[0].status, 'planned');

    // Re-settle 600.00 so net realized = 600.00
    await finance.settleReceivable(rec.id, { accountId: 1, amount: '600.00' }, actor);

    // 6. Executive Overview matches persisted SQL truth
    const summary = await overview.getExecutiveOverview();
    assert.equal(summary.kpis.activeClientsCount, 1);
    assert.equal(summary.kpis.activeProjectsCount, 1);
    assert.equal(summary.kpis.overdueTasksCount, 1);
    assert.equal(summary.cashflow.realizedInflow, '600.00');
    assert.equal(summary.cashflow.projectedReceivablesOpen, '400.00');
  } finally {
    await db.close();
  }
});

test('Phase 3 RBAC: viewer cannot mutate CRM/Finance and receives HTTP 403', async () => {
  const { db, sql } = await setupFullTestDb();
  try {
    const settings = new SettingsRepository(sql);
    await settings.assignRole(1, 'owner', { id: 1, email: 'owner@yesode.com' });
    await settings.assignRole(2, 'viewer', { id: 1, email: 'owner@yesode.com' });

    let statusCode = 0;
    let bodyOut: Record<string, unknown> = {};
    const res = {
      setHeader: () => res,
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(d: Record<string, unknown>) {
        bodyOut = d;
        return res;
      },
    } as unknown as VercelResponse;

    await handleInternalOsRequest(
      {
        method: 'POST',
        headers: { host: 'console.yesode.com', origin: 'https://console.yesode.com' },
        query: { action: 'crm-company-create' },
        body: { name: 'Unauthorized Co' },
      } as unknown as VercelRequest,
      res,
      sql,
      { id: 2, email: 'viewer@yesode.com' }
    );

    assert.equal(statusCode, 403);
    assert.match(String(bodyOut.error || ''), /requires role/i);
  } finally {
    await db.close();
  }
});
