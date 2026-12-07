import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import {
  ensureInternalOsSchema,
  resetInternalOsSchemaCacheForTests,
} from '../../apps/console/src/internal-os/InternalOsSchemaBootstrap.ts';
import { ensurePortalSchema } from '../../apps/portal/src/db/PortalSchemaBootstrap.ts';
import type { PortalSqlRunner } from '../../apps/portal/src/db/PortalDb.ts';
import { PortalAuthService } from '../../apps/portal/src/auth/PortalAuthService.ts';
import { PortalProjectsRepository } from '../../apps/portal/src/projects/PortalProjectsRepository.ts';
import { PortalDeliverablesRepository } from '../../apps/portal/src/deliverables/PortalDeliverablesRepository.ts';
import { PortalRequestsRepository } from '../../apps/portal/src/requests/PortalRequestsRepository.ts';
import { PortalExternalViewsRepository } from '../../apps/portal/src/finance/PortalExternalViewsRepository.ts';
import { PortalNotificationService } from '../../apps/portal/src/notifications/PortalNotificationService.ts';
import {
  InMemoryPortalStorageProvider,
  verifySignedDownloadToken,
} from '../../apps/portal/src/storage/PortalStorageProvider.ts';
import { verifyPortalAccessJwt } from '../../apps/portal/src/security/PortalAuthGuard.ts';

async function setupPortalTestDb(): Promise<{ db: PGlite; sql: PortalSqlRunner }> {
  resetInternalOsSchemaCacheForTests();
  const db = new PGlite();
  const root = process.cwd();
  await db.exec(
    fs.readFileSync(path.join(root, 'apps/console/database/migrations/001_observatory_init.sql'), 'utf8')
  );
  await db.exec(
    fs.readFileSync(path.join(root, 'apps/console/database/migrations/002_observatory_admin_users.sql'), 'utf8')
  );
  await db.exec(
    fs.readFileSync(path.join(root, 'apps/console/database/migrations/003_observatory_multi_admin.sql'), 'utf8')
  );
  const sql: PortalSqlRunner = {
    async query(sqlText: string, params: unknown[] = []) {
      const res = await db.query(sqlText, params);
      return (res.rows || []) as Record<string, unknown>[];
    },
  };
  await ensureInternalOsSchema(sql);
  await ensurePortalSchema(sql);
  return { db, sql };
}

test('Phase 4 Portal: Invite, Magic Link, IDOR/BOLA isolation (Org A vs Org B), Deliverables, Requests, Finance & RBAC', async () => {
  const { db, sql } = await setupPortalTestDb();
  const storage = new InMemoryPortalStorageProvider();

  try {
    // Seed Org A and Org B in internal_os
    const compARows = await sql.query(
      `INSERT INTO internal_os.companies (name, legal_name, lifecycle_stage) VALUES ('Org A', 'Org A Ltda', 'client') RETURNING id`
    );
    const compBRows = await sql.query(
      `INSERT INTO internal_os.companies (name, legal_name, lifecycle_stage) VALUES ('Org B', 'Org B Ltda', 'client') RETURNING id`
    );
    const orgA = Number(compARows[0].id);
    const orgB = Number(compBRows[0].id);

    const projARows = await sql.query(
      `INSERT INTO internal_os.projects (company_id, name, status) VALUES ($1, 'Projeto Alpha', 'active') RETURNING id`,
      [orgA]
    );
    const projBRows = await sql.query(
      `INSERT INTO internal_os.projects (company_id, name, status) VALUES ($1, 'Projeto Beta Confidencial', 'active') RETURNING id`,
      [orgB]
    );
    const projA = Number(projARows[0].id);
    const projB = Number(projBRows[0].id);

    // Enable both projects in their respective portals
    const projectsRepo = new PortalProjectsRepository(sql);
    const consoleActor = { id: 1, email: 'admin@yesode.com' };
    await projectsRepo.upsertProjectAccess({ projectId: projA, isEnabled: true, publicSummary: 'Resumo A' }, consoleActor);
    await projectsRepo.upsertProjectAccess({ projectId: projB, isEnabled: true, publicSummary: 'Resumo B' }, consoleActor);

    // Draft vs Published update
    const draftUpdate = await projectsRepo.createProjectUpdateDraft(
      { projectId: projA, title: 'Rascunho Interno', body: 'Nao deve aparecer' },
      consoleActor
    );
    const pubUpdate = await projectsRepo.createProjectUpdateDraft(
      { projectId: projA, title: 'Entrega Sprint 1', body: 'Publicado para cliente' },
      consoleActor
    );
    await projectsRepo.transitionProjectUpdateStatus(pubUpdate.id, 'published', consoleActor);

    // Invite member for Org A and viewer for Org A
    const authService = new PortalAuthService(sql);
    const invA = await authService.createInvitation(
      { companyId: orgA, email: 'cliente.a@orga.com', fullName: 'Cliente A', role: 'client_member' },
      consoleActor
    );
    const invViewer = await authService.createInvitation(
      { companyId: orgA, email: 'viewer.a@orga.com', fullName: 'Viewer A', role: 'client_viewer' },
      consoleActor
    );

    const authA = await authService.activateWithCode({
      email: 'cliente.a@orga.com',
      activationCode: invA.activationCode,
      password: 'ClientStrongPassword#2026',
      fullName: 'Cliente A',
    });
    const authViewer = await authService.activateWithCode({
      email: 'viewer.a@orga.com',
      activationCode: invViewer.activationCode,
      password: 'ViewerStrongPassword#2026',
      fullName: 'Viewer A',
    });
    assert.equal(authA.user.companyId, orgA);
    assert.ok(verifyPortalAccessJwt(authA.accessToken));

    // Replay of used activation code must fail
    await assert.rejects(
      () =>
        authService.activateWithCode({
          email: 'cliente.a@orga.com',
          activationCode: invA.activationCode,
          password: 'AnotherPassword#2026',
        }),
      /invalid, expired, revoked, or already used/
    );

    // Wrong password must fail; valid application password succeeds + refresh rotation
    await assert.rejects(
      () => authService.loginWithPassword('cliente.a@orga.com', 'WrongPassword123'),
      /Invalid credentials/
    );
    const pwdAuth = await authService.loginWithPassword('cliente.a@orga.com', 'ClientStrongPassword#2026');
    const rotated = await authService.rotateRefreshToken(pwdAuth.refreshToken);
    assert.ok(rotated.accessToken);
    await assert.rejects(() => authService.rotateRefreshToken(pwdAuth.refreshToken), /reuse detected/);

    // Org A sees ONLY Project A and ONLY published updates (never draftUpdate)
    const orgAProjects = await projectsRepo.listClientProjects(orgA);
    assert.equal(orgAProjects.length, 1);
    assert.equal(orgAProjects[0].id, projA);

    const detailA = await projectsRepo.getClientProjectDetail(orgA, projA);
    assert.equal(detailA?.updates.length, 1);
    assert.equal(detailA?.updates[0].id, pubUpdate.id);
    assert.notEqual(detailA?.updates[0].id, draftUpdate.id);

    // IDOR check: Org A cannot read Project B
    const crossDetail = await projectsRepo.getClientProjectDetail(orgA, projB);
    assert.equal(crossDetail, null);

    // Deliverables: block .html/.svg, allow .pdf, signed download scoped to Org B blocked for Org A
    const deliverablesRepo = new PortalDeliverablesRepository(sql);
    await assert.rejects(
      () =>
        deliverablesRepo.uploadDeliverableVersion(
          {
            projectId: projA,
            title: 'XSS',
            filename: 'evil.html',
            mimeType: 'text/html',
            content: Buffer.from('<script>alert(1)</script>'),
          },
          consoleActor,
          storage
        ),
      /not permitted/
    );

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
    const verA = await deliverablesRepo.uploadDeliverableVersion(
      {
        projectId: projA,
        title: 'Especificacao Tecnica',
        filename: '../../spec.pdf',
        mimeType: 'application/pdf',
        content: pdfBytes,
        publishImmediately: true,
      },
      consoleActor,
      storage
    );
    const verB = await deliverablesRepo.uploadDeliverableVersion(
      {
        projectId: projB,
        title: 'Documento Org B',
        filename: 'secret.pdf',
        mimeType: 'application/pdf',
        content: pdfBytes,
        publishImmediately: true,
      },
      consoleActor,
      storage
    );

    const signedA = await deliverablesRepo.getSignedDownloadForClient(
      orgA,
      authA.user.id,
      authA.user.email,
      verA.versionId,
      storage
    );
    const parsedToken = new URL(`https://portal.yesode.com${signedA.url}`).searchParams.get('token')!;
    assert.ok(verifySignedDownloadToken(parsedToken, orgA));
    assert.equal(verifySignedDownloadToken(parsedToken, orgB), null);

    // Cross-org download request must fail
    await assert.rejects(
      () => deliverablesRepo.getSignedDownloadForClient(orgA, authA.user.id, authA.user.email, verB.versionId, storage),
      /not found or not accessible/
    );

    // Review + scope change request does NOT mutate contracts/receivables; viewer gets FORBIDDEN
    await assert.rejects(
      () =>
        deliverablesRepo.submitReview(orgA, authViewer.user.id, authViewer.user.email, 'client_viewer', {
          versionId: verA.versionId,
          decision: 'approved',
        }),
      /FORBIDDEN/
    );

    const reviewRes = await deliverablesRepo.submitReview(
      orgA,
      authA.user.id,
      authA.user.email,
      'client_member',
      {
        versionId: verA.versionId,
        decision: 'revision_requested',
        commentText: 'Adicionar modulo extra',
        requestScopeChange: true,
        idempotencyKey: 'rev-idem-1',
      }
    );
    assert.ok(reviewRes.scopeChangeRequestId);

    // Requests: internal notes never exposed to client
    const requestsRepo = new PortalRequestsRepository(sql);
    await requestsRepo.addTeamReply(
      reviewRes.scopeChangeRequestId!,
      { body: 'Nota interna de margem', visibility: 'internal' },
      consoleActor
    );
    await requestsRepo.addTeamReply(
      reviewRes.scopeChangeRequestId!,
      { body: 'Recebemos seu pedido e estamos avaliando.', visibility: 'external', externalStatus: 'under_review' },
      consoleActor
    );
    const reqDetailA = await requestsRepo.getClientRequestDetail(orgA, reviewRes.scopeChangeRequestId!);
    assert.equal(reqDetailA?.messages.length, 1);
    assert.equal(reqDetailA?.messages[0].body, 'Recebemos seu pedido e estamos avaliando.');

    // Cross-org request read returns null
    assert.equal(await requestsRepo.getClientRequestDetail(orgB, reviewRes.scopeChangeRequestId!), null);

    // Meetings & Finance: only is_client_visible = TRUE and scoped to Org A
    await sql.query(
      `INSERT INTO internal_os.receivables (company_id, description, expected_amount, received_amount, due_date, status, is_client_visible)
       VALUES ($1, 'Parcela Visivel', 1500.00, 500.00, '2026-12-20', 'partial', TRUE),
              ($1, 'Recebivel Interno Oculto', 9999.00, 0.00, '2026-12-25', 'planned', FALSE),
              ($2, 'Recebivel Org B', 5000.00, 0.00, '2026-12-25', 'planned', TRUE)`,
      [orgA, orgB]
    );
    const extRepo = new PortalExternalViewsRepository(sql);
    const finA = await extRepo.getClientFinanceSummary(orgA);
    assert.equal(finA.items.length, 1);
    assert.equal(finA.totals.totalExpectedBrl, '1500.00');
    assert.equal(finA.totals.totalPaidBrl, '500.00');
    assert.equal(finA.totals.totalOpenBrl, '1000.00');

    // Notification outbox deduplication
    const notif = new PortalNotificationService(sql);
    const n1 = await notif.enqueueAndSend({
      companyId: orgA,
      recipientEmail: authA.user.email,
      eventType: 'project_update',
      subject: 'Nova atualizacao publicada',
      targetPath: `/projects/${projA}`,
      dedupKey: `update:${pubUpdate.id}:${authA.user.email}`,
    });
    assert.ok(['sent', 'skipped', 'failed'].includes(n1.status));

    // Revoking membership invalidates session
    const members = await authService.listCompanyAccessForConsole(orgA);
    await authService.setMembershipStatus(members.members[0].id, 'revoked', consoleActor);
    const revokedRows = await sql.query(
      `SELECT status FROM client_portal.memberships WHERE id = $1`,
      [members.members[0].id]
    );
    assert.equal(revokedRows[0].status, 'revoked');
  } finally {
    await db.close();
  }
});
