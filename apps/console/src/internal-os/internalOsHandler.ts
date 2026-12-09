import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getObservatoryRuntime } from '../observatory/application/ObservatoryContainer.ts';
import { AdminCookieSessionManager } from '../observatory/infrastructure/security/AdminCookieSessionManager.ts';
import { handleObservatoryHttpError, parseJsonBody } from '../observatory/infrastructure/http/httpUtils.ts';
import { AdminHostGuard } from '../security/AdminHostGuard.ts';
import { AuthorizationGuard, ForbiddenRoleError, type InternalRole } from '../security/AuthorizationGuard.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';
import { SettingsRepository } from '../settings/SettingsRepository.ts';
import { CrmRepository, type LeadStatus } from '../crm/CrmRepository.ts';
import { ClientsRepository } from '../clients/ClientsRepository.ts';
import { ProjectsRepository, type ProjectStatus, type TaskStatus } from '../projects/ProjectsRepository.ts';
import { MeetingsRepository } from '../meetings/MeetingsRepository.ts';
import { FinanceRepository } from '../finance/FinanceRepository.ts';
import { OverviewRepository } from '../overview/OverviewRepository.ts';
import { PortalBridgeService } from './PortalBridgeService.ts';
import { createNeonSqlRunner, type InternalSqlRunner } from './InternalOsDb.ts';
import { ensureInternalOsSchema } from './InternalOsSchemaBootstrap.ts';

export async function handleInternalOsRequest(
  req: VercelRequest,
  res: VercelResponse,
  injectedSql?: InternalSqlRunner,
  injectedActor?: { id: number; email: string }
) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (!AdminHostGuard.isAllowed(req)) {
    return res.status(403).json({ error: 'Administrative endpoint restricted to Console host.' });
  }
  if (!AdminCookieSessionManager.verifyOriginForMutation(req) || !AdminHostGuard.isCsrfSafe(req)) {
    return res.status(403).json({ error: 'Invalid request origin (CSRF protection).' });
  }

  let actor = injectedActor;
  if (!actor) {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    const authCheck = await AdminCookieSessionManager.isAuthenticatedRequest(
      req,
      runtime.storage,
      runtime.buffer
    );
    if (!authCheck.authenticated || !authCheck.adminId) {
      return res.status(401).json({ code: 'TOKEN_EXPIRED', error: 'Unauthorized.' });
    }
    actor = {
      id: authCheck.adminId,
      email: authCheck.email || authCheck.username || 'admin@yesode.com',
    };
  }

  const sql = injectedSql || createNeonSqlRunner();
  await ensureInternalOsSchema(sql);

  const action = String(req.query.action || 'overview');
  const body = parseJsonBody(req);

  try {
    const role = await AuthorizationGuard.resolveUserRole(sql, actor.id);

    if (action === 'overview' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const data = await new OverviewRepository(sql).getExecutiveOverview();
      return res.status(200).json({ ok: true, role, ...data });
    }

    if (action === 'notification-read' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await new OverviewRepository(sql).markNotificationRead(Number(body.id));
      return res.status(200).json({ ok: true });
    }

    const crm = new CrmRepository(sql);
    if (action === 'crm-companies' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await crm.listCompanies({
          search: String(req.query.search || ''),
          stage: String(req.query.stage || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'crm-company-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await crm.createCompany(
        {
          name: String(body.name || ''),
          legalName: body.legalName ? String(body.legalName) : undefined,
          domain: body.domain ? String(body.domain) : undefined,
          segment: body.segment ? String(body.segment) : undefined,
          origin: body.origin ? String(body.origin) : undefined,
          notes: body.notes ? String(body.notes) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }

    if (action === 'crm-contacts' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await crm.listContacts({
          companyId: req.query.companyId ? Number(req.query.companyId) : undefined,
          search: String(req.query.search || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'crm-contact-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await crm.createContact(
        {
          companyId: body.companyId ? Number(body.companyId) : null,
          name: String(body.name || ''),
          email: body.email ? String(body.email) : undefined,
          phone: body.phone ? String(body.phone) : undefined,
          roleTitle: body.roleTitle ? String(body.roleTitle) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }

    if (action === 'crm-leads' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await crm.listLeads({
          status: String(req.query.status || ''),
          search: String(req.query.search || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'crm-lead-triage' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const updated = await crm.triageLead(Number(body.id), String(body.status) as LeadStatus, actor);
      return res.status(updated ? 200 : 404).json({ ok: Boolean(updated), item: updated });
    }
    if (action === 'crm-lead-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!name || !email) {
        return res.status(400).json({ ok: false, error: 'Nome e e-mail do lead são obrigatórios.' });
      }
      const rows = await sql.query(
        `INSERT INTO internal_os.leads (
           name, email_normalized, phone, company_name, message, source, status, email_delivery_status
         ) VALUES ($1, $2, $3, $4, $5, $6, 'new', 'sent')
         RETURNING id, name, email_normalized, company_name, source, status, email_delivery_status, created_at`,
        [
          name,
          email,
          body.phone ? String(body.phone).trim() : null,
          body.companyName ? String(body.companyName).trim() : null,
          body.message ? String(body.message).trim() : '',
          body.source ? String(body.source).trim() : 'manual',
        ],
      );
      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'crm_lead',
        entityId: String(rows[0].id),
        action: 'create_manual',
        summary: { name, email },
      });
      return res.status(201).json({ ok: true, item: rows[0] });
    }

    if (action === 'crm-stages' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json({ items: await crm.listPipelineStages() });
    }
    if (action === 'crm-opportunities' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await crm.listOpportunities({
          stage: String(req.query.stage || ''),
          search: String(req.query.search || ''),
          onlyStalled: req.query.onlyStalled === 'true',
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'crm-opportunity-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await crm.createOpportunity(
        {
          companyId: Number(body.companyId),
          primaryContactId: body.primaryContactId ? Number(body.primaryContactId) : null,
          sourceLeadId: body.sourceLeadId ? Number(body.sourceLeadId) : null,
          title: String(body.title || ''),
          estimatedValue: body.estimatedValue ? String(body.estimatedValue) : '0.00',
          currency: body.currency ? String(body.currency) : 'BRL',
          stageSlug: body.stageSlug ? String(body.stageSlug) : 'qualified',
          nextAction: body.nextAction ? String(body.nextAction) : '',
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'crm-opportunity-stage' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const updated = await crm.moveOpportunityStage(
        Number(body.id),
        {
          toStage: String(body.toStage || ''),
          note: body.note ? String(body.note) : undefined,
          lossReason: body.lossReason ? String(body.lossReason) : undefined,
          nextAction: body.nextAction !== undefined ? String(body.nextAction) : undefined,
        },
        actor
      );
      return res.status(updated ? 200 : 404).json({ ok: Boolean(updated), item: updated });
    }
    if (action === 'crm-opportunity-history' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json({ items: await crm.getOpportunityHistory(Number(req.query.id)) });
    }

    if (action === 'crm-activities' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json({
        items: await crm.listActivities(String(req.query.entityType || ''), Number(req.query.entityId)),
      });
    }
    if (action === 'crm-activity-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await crm.createActivity(
        {
          entityType: String(body.entityType || 'company'),
          entityId: Number(body.entityId),
          kind: String(body.kind || 'note'),
          title: String(body.title || ''),
          body: body.body ? String(body.body) : '',
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }

    const clients = new ClientsRepository(sql);
    if (action === 'clients' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await clients.listClients({
          search: String(req.query.search || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'client-detail' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const detail = await clients.getClientDetail(Number(req.query.id));
      return res.status(detail ? 200 : 404).json(detail || { error: 'Client not found.' });
    }
    if (action === 'client-update' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await clients.updateClient(
        Number(body.companyId),
        {
          name: body.name ? String(body.name) : undefined,
          domain: typeof body.domain === 'string' ? body.domain : undefined,
          segment: typeof body.segment === 'string' ? body.segment : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'client-note-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await clients.createClientNote(
        Number(body.companyId),
        {
          kind: body.kind ? String(body.kind) : 'note',
          title: String(body.title || ''),
          body: body.body ? String(body.body) : '',
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'client-report-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await clients.createClientReport(
        Number(body.companyId),
        {
          projectId: body.projectId ? Number(body.projectId) : null,
          reportType: body.reportType ? String(body.reportType) : 'weekly',
          healthStatus: body.healthStatus ? String(body.healthStatus) : 'on_track',
          periodLabel: body.periodLabel ? String(body.periodLabel) : '',
          title: String(body.title || ''),
          summary: String(body.summary || ''),
          highlights: body.highlights ? String(body.highlights) : '',
          risks: body.risks ? String(body.risks) : '',
          nextSteps: body.nextSteps ? String(body.nextSteps) : '',
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'client-decision-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await clients.createClientDecision(
        Number(body.companyId),
        {
          projectId: body.projectId ? Number(body.projectId) : null,
          category: body.category ? String(body.category) : 'architecture',
          status: body.status ? String(body.status) : 'approved',
          title: String(body.title || ''),
          context: body.context ? String(body.context) : '',
          decisionText: String(body.decisionText || ''),
          impact: body.impact ? String(body.impact) : '',
          decidedBy: body.decidedBy ? String(body.decidedBy) : undefined,
          decidedAt: body.decidedAt ? String(body.decidedAt) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'client-decision-status' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await clients.updateClientDecisionStatus(
        Number(body.companyId),
        Number(body.decisionId),
        String(body.status || 'approved'),
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'client-convert' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const converted = await clients.convertWonOpportunityToClient(
        {
          opportunityId: Number(body.opportunityId),
          contractTitle: body.contractTitle ? String(body.contractTitle) : undefined,
          scopeSummary: body.scopeSummary ? String(body.scopeSummary) : undefined,
          createProject: Boolean(body.createProject),
          projectName: body.projectName ? String(body.projectName) : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true, ...converted });
    }
    if (action === 'client-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const companyName = String(body.companyName || '').trim();
      if (!companyName) {
        return res.status(400).json({ ok: false, error: 'Nome da empresa/cliente é obrigatório.' });
      }
      const coRows = await sql.query(
        `INSERT INTO internal_os.companies (
           name, domain, segment, origin, lifecycle_stage, client_since, created_by
         ) VALUES ($1, $2, $3, 'legacy_client', 'client', NOW(), $4)
         RETURNING id, name`,
        [
          companyName,
          body.domain ? String(body.domain).trim() : null,
          body.segment ? String(body.segment).trim() : null,
          actor.id,
        ],
      );
      const companyId = Number(coRows[0].id);

      const contactName = body.contactName ? String(body.contactName).trim() : '';
      const contactEmail = body.contactEmail ? String(body.contactEmail).trim().toLowerCase() : '';
      if (contactName) {
        await sql.query(
          `INSERT INTO internal_os.contacts (company_id, name, email_normalized, phone, role_title, created_by)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            companyId,
            contactName,
            contactEmail || null,
            body.contactPhone ? String(body.contactPhone).trim() : null,
            body.contactRole ? String(body.contactRole).trim() : null,
            actor.id,
          ],
        );
      }

      const contractVal = Number(body.contractValue || 0);
      if (body.contractTitle && Number.isFinite(contractVal)) {
        await sql.query(
          `INSERT INTO internal_os.contracts (
             company_id, title, scope_summary, contract_value, currency, status, start_date, created_by
           ) VALUES ($1, $2, $3, $4, 'BRL', 'active', CURRENT_DATE, $5)`,
          [
            companyId,
            String(body.contractTitle).trim(),
            body.scopeSummary ? String(body.scopeSummary).trim() : '',
            contractVal.toFixed(2),
            actor.id,
          ],
        );
      }

      await AuditLogService.record(sql, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'client_company',
        entityId: String(companyId),
        action: 'create_legacy_client',
        summary: { companyName, hasContact: Boolean(contactName), contractVal },
      });
      return res.status(201).json({ ok: true, companyId });
    }

    const projects = new ProjectsRepository(sql);
    if (action === 'projects' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await projects.listProjects({
          status: String(req.query.status || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'project-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await projects.createProject(
        {
          companyId: Number(body.companyId),
          opportunityId: body.opportunityId ? Number(body.opportunityId) : null,
          name: String(body.name || ''),
          scopeSummary: body.scopeSummary ? String(body.scopeSummary) : '',
          status: (body.status ? String(body.status) : 'planned') as ProjectStatus,
          targetEndDate: body.targetEndDate ? String(body.targetEndDate) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'project-update' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await projects.recordProjectUpdate(
        Number(body.projectId),
        {
          status: body.status ? (String(body.status) as ProjectStatus) : undefined,
          scopeSummary: body.scopeSummary !== undefined ? String(body.scopeSummary) : undefined,
          kind: (String(body.kind || 'status') as 'status' | 'blocker' | 'scope_change'),
          summary: String(body.summary || ''),
        },
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'tasks' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await projects.listTasks({
          projectId: req.query.projectId ? Number(req.query.projectId) : undefined,
          onlyOverdue: req.query.onlyOverdue === 'true',
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'task-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await projects.createTask(
        {
          projectId: body.projectId ? Number(body.projectId) : null,
          title: String(body.title || ''),
          description: body.description ? String(body.description) : '',
          dueDate: body.dueDate ? String(body.dueDate) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'task-status' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await projects.updateTaskStatus(
        Number(body.taskId),
        String(body.status || 'todo') as TaskStatus,
        body.blockedReason ? String(body.blockedReason) : null,
        actor
      );
      return res.status(200).json({ ok: true });
    }

    const meetings = new MeetingsRepository(sql);
    if (action === 'meetings' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await meetings.listMeetings({
          companyId: req.query.companyId ? Number(req.query.companyId) : undefined,
          opportunityId: req.query.opportunityId ? Number(req.query.opportunityId) : undefined,
          projectId: req.query.projectId ? Number(req.query.projectId) : undefined,
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'meeting-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await meetings.createMeeting(
        {
          title: String(body.title || ''),
          scheduledAt: String(body.scheduledAt || new Date().toISOString()),
          timezone: body.timezone ? String(body.timezone) : 'America/Sao_Paulo',
          locationOrLink: body.locationOrLink ? String(body.locationOrLink) : undefined,
          participants: Array.isArray(body.participants) ? body.participants.map(String) : [],
          agenda: body.agenda ? String(body.agenda) : '',
          companyId: body.companyId ? Number(body.companyId) : null,
          opportunityId: body.opportunityId ? Number(body.opportunityId) : null,
          projectId: body.projectId ? Number(body.projectId) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'meeting-outcome' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await meetings.updateMeetingOutcome(
        Number(body.meetingId),
        {
          notes: body.notes !== undefined ? String(body.notes) : undefined,
          decisions: body.decisions !== undefined ? String(body.decisions) : undefined,
          status: body.status ? (String(body.status) as 'scheduled' | 'completed' | 'cancelled') : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'meeting-followup-task' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const resTask = await meetings.convertFollowupToTask(
        Number(body.meetingId),
        {
          title: String(body.title || ''),
          dueDate: body.dueDate ? String(body.dueDate) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, ...resTask });
    }

    const finance = new FinanceRepository(sql);
    if (action === 'finance-meta' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(await finance.listAccountsAndCategories());
    }
    if (action === 'finance-summary' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(await finance.getCashflowSummary(String(req.query.currency || 'BRL')));
    }
    if (action === 'receivables' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await finance.listReceivables({
          status: String(req.query.status || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'receivable-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const created = await finance.createReceivable(
        {
          companyId: body.companyId ? Number(body.companyId) : null,
          projectId: body.projectId ? Number(body.projectId) : null,
          description: String(body.description || ''),
          expectedAmount: String(body.expectedAmount || '0.00'),
          dueDate: String(body.dueDate || new Date().toISOString().slice(0, 10)),
          invoiceRef: body.invoiceRef ? String(body.invoiceRef) : undefined,
          entryType: body.entryType ? String(body.entryType) : 'revenue',
          isRecurring: Boolean(body.isRecurring),
          recurrenceInterval: body.recurrenceInterval ? String(body.recurrenceInterval) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'receivable-settle' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const settled = await finance.settleReceivable(
        Number(body.receivableId),
        {
          accountId: Number(body.accountId || 1),
          amount: String(body.amount || '0.00'),
          description: body.description ? String(body.description) : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true, ...settled });
    }
    if (action === 'payables' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      return res.status(200).json(
        await finance.listPayables({
          status: String(req.query.status || ''),
          page: req.query.page,
          pageSize: req.query.pageSize,
        })
      );
    }
    if (action === 'payable-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const created = await finance.createPayable(
        {
          vendorName: String(body.vendorName || ''),
          projectId: body.projectId ? Number(body.projectId) : null,
          description: String(body.description || ''),
          expectedAmount: String(body.expectedAmount || '0.00'),
          dueDate: String(body.dueDate || new Date().toISOString().slice(0, 10)),
          entryType: body.entryType ? String(body.entryType) : 'operational_cost',
          isRecurring: Boolean(body.isRecurring),
          recurrenceInterval: body.recurrenceInterval ? String(body.recurrenceInterval) : null,
        },
        actor
      );
      return res.status(201).json({ ok: true, item: created });
    }
    if (action === 'payable-settle' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const settled = await finance.settlePayable(
        Number(body.payableId),
        {
          accountId: Number(body.accountId || 1),
          amount: String(body.amount || '0.00'),
          description: body.description ? String(body.description) : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true, ...settled });
    }
    if (action === 'finance-budgets' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const monthKey = String(req.query.monthKey || new Date().toISOString().slice(0, 7));
      return res.status(200).json({ items: await finance.listBudgets(monthKey) });
    }
    if (action === 'finance-budget-upsert' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const item = await finance.upsertBudget(
        {
          categoryName: String(body.categoryName || ''),
          monthKey: String(body.monthKey || new Date().toISOString().slice(0, 7)),
          budgetAmount: String(body.budgetAmount || '0.00'),
          notes: body.notes ? String(body.notes) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true, item });
    }
    if (action === 'transaction-reverse' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const rev = await finance.reverseTransaction(
        Number(body.transactionId),
        String(body.reason || ''),
        actor
      );
      return res.status(200).json({ ok: true, ...rev });
    }
    if (action === 'finance-csv' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const csv = await finance.exportTransactionsCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.status(200).send(csv);
    }

    const settingsRepo = new SettingsRepository(sql);
    if (action === 'settings' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'viewer');
      const [company, users] = await Promise.all([
        settingsRepo.getCompanySettings(),
        AuthorizationGuard.hasMinimumRole(role, 'admin')
          ? settingsRepo.listUsersWithRoles()
          : Promise.resolve([]),
      ]);
      return res.status(200).json({ ok: true, role, company, users });
    }
    if (action === 'settings-company' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'owner');
      const updated = await settingsRepo.updateCompanySettings(
        {
          companyName: body.companyName ? String(body.companyName) : undefined,
          legalName: body.legalName ? String(body.legalName) : undefined,
          taxId: body.taxId ? String(body.taxId) : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true, company: updated });
    }
    if (action === 'settings-role' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'owner');
      await settingsRepo.assignRole(
        Number(body.adminUserId),
        String(body.role) as InternalRole,
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'audit-logs' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      return res.status(200).json({ items: await AuditLogService.listRecent(sql, 100) });
    }

    const portalBridge = new PortalBridgeService(sql);
    if (action === 'portal-access' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const companyId = Number(req.query.companyId);
      if (!Number.isFinite(companyId)) return res.status(400).json({ error: 'Invalid companyId.' });
      return res.status(200).json({ ok: true, ...(await portalBridge.listCompanyPortalAccess(companyId)) });
    }
    if (action === 'portal-invite' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const created = await portalBridge.createInvitation(
        {
          companyId: Number(body.companyId),
          email: String(body.email || ''),
          fullName: body.fullName ? String(body.fullName) : undefined,
          role: String(body.role || 'client_member'),
          projectIds: Array.isArray(body.projectIds) ? body.projectIds.map(Number) : [],
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'portal-membership-status' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      await portalBridge.setMembershipStatus(
        Number(body.membershipId),
        String(body.status) as 'active' | 'suspended' | 'revoked',
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'portal-project-access' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await portalBridge.upsertProjectAccess(
        {
          projectId: Number(body.projectId),
          isEnabled: Boolean(body.isEnabled),
          publicName: body.publicName ? String(body.publicName) : undefined,
          publicSummary: body.publicSummary ? String(body.publicSummary) : undefined,
          externalStatus: body.externalStatus ? String(body.externalStatus) : undefined,
          nextSteps: body.nextSteps ? String(body.nextSteps) : undefined,
        },
        actor
      );
      return res.status(200).json({ ok: true });
    }
    if (action === 'portal-project-update' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await portalBridge.publishProjectUpdate(
        {
          projectId: Number(body.projectId),
          title: String(body.title || ''),
          body: String(body.body || ''),
          nextSteps: body.nextSteps ? String(body.nextSteps) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'portal-requests' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      return res.status(200).json({ ok: true, items: await portalBridge.listClientRequestsQueue() });
    }
    if (action === 'portal-request-reply' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      await portalBridge.replyClientRequest(
        {
          requestId: Number(body.requestId),
          body: String(body.body || ''),
          visibility: String(body.visibility || 'external') as 'external' | 'internal',
          externalStatus: body.externalStatus ? String(body.externalStatus) : undefined,
        },
        actor
      );
      return res.status(201).json({ ok: true });
    }
    if (action === 'portal-request-task' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const converted = await portalBridge.convertRequestToTask(Number(body.requestId), actor);
      return res.status(201).json({ ok: true, ...converted });
    }
    if (action === 'portal-admin-preview' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'admin');
      const preview = await portalBridge.createAdminPreviewToken(Number(body.companyId), actor);
      return res.status(201).json({ ok: true, ...preview });
    }
    if (action === 'portal-announcements' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      return res.status(200).json({ ok: true, items: await portalBridge.listAnnouncements() });
    }
    if (action === 'portal-announcement-create' && req.method === 'POST') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      const created = await portalBridge.createAnnouncement(
        {
          companyId: body.companyId != null && body.companyId !== '' ? Number(body.companyId) : null,
          category: body.category ? String(body.category) : 'news',
          title: String(body.title || ''),
          body: String(body.body || ''),
        },
        actor
      );
      return res.status(201).json({ ok: true, ...created });
    }
    if (action === 'portal-feedbacks' && req.method === 'GET') {
      await AuthorizationGuard.requireRole(sql, actor.id, 'member');
      return res.status(200).json({ ok: true, items: await portalBridge.listFeedbackRatings() });
    }

    return res.status(400).json({ error: 'Unknown Internal OS action.' });
  } catch (err: unknown) {
    if (err instanceof ForbiddenRoleError) {
      return res.status(403).json({ error: err.message });
    }
    return handleObservatoryHttpError(res, err);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleInternalOsRequest(req, res);
}
