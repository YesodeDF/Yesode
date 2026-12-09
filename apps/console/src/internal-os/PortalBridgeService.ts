import crypto from 'node:crypto';
import type { InternalSqlRunner } from './InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';
import { HttpDomainError } from '../observatory/infrastructure/http/httpUtils.ts';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export class PortalBridgeService {
  constructor(private readonly sql: InternalSqlRunner) {}

  public async ensurePortalTables(): Promise<void> {
    await this.sql.query(`CREATE SCHEMA IF NOT EXISTS client_portal`);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.users (
        id BIGSERIAL PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        job_title TEXT NOT NULL DEFAULT '',
        password_hash TEXT,
        activated_at TIMESTAMPTZ,
        session_version INTEGER NOT NULL DEFAULT 1,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      ALTER TABLE client_portal.users
        ADD COLUMN IF NOT EXISTS password_hash TEXT,
        ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.memberships (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES client_portal.users(id) ON DELETE CASCADE,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('client_owner', 'client_member', 'client_viewer')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
        invited_by_user_id INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (user_id, company_id)
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.invitations (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        full_name TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL CHECK (role IN ('client_owner', 'client_member', 'client_viewer')),
        project_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
        token_hash TEXT NOT NULL UNIQUE,
        activation_code_hash TEXT UNIQUE,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
        invited_by_user_id INTEGER,
        invited_by_email TEXT,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      ALTER TABLE client_portal.invitations
        ADD COLUMN IF NOT EXISTS activation_code_hash TEXT UNIQUE
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.project_access (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
        is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        public_name TEXT NOT NULL DEFAULT '',
        public_summary TEXT NOT NULL DEFAULT '',
        external_status TEXT NOT NULL DEFAULT 'in_progress',
        next_steps TEXT NOT NULL DEFAULT '',
        updated_by_email TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (project_id)
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.project_updates (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        project_id BIGINT NOT NULL REFERENCES internal_os.projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        next_steps TEXT NOT NULL DEFAULT '',
        publish_status TEXT NOT NULL DEFAULT 'draft',
        author_email TEXT,
        approved_by_email TEXT,
        approved_at TIMESTAMPTZ,
        published_by_email TEXT,
        published_at TIMESTAMPTZ,
        withdrawn_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.requests (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
        created_by_user_id BIGINT,
        created_by_email TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        external_status TEXT NOT NULL DEFAULT 'received',
        internal_priority TEXT NOT NULL DEFAULT 'medium',
        assigned_to_user_id INTEGER,
        linked_task_id BIGINT REFERENCES internal_os.tasks(id) ON DELETE SET NULL,
        idempotency_key TEXT UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.request_messages (
        id BIGSERIAL PRIMARY KEY,
        request_id BIGINT NOT NULL REFERENCES client_portal.requests(id) ON DELETE CASCADE,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        author_type TEXT NOT NULL,
        author_email TEXT NOT NULL,
        visibility TEXT NOT NULL DEFAULT 'external',
        body TEXT NOT NULL,
        idempotency_key TEXT UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      ALTER TABLE client_portal.invitations
        ADD COLUMN IF NOT EXISTS activation_code_hash TEXT UNIQUE
    `);
    await this.sql.query(`
      ALTER TABLE internal_os.meetings
        ADD COLUMN IF NOT EXISTS is_client_visible BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS client_summary TEXT NOT NULL DEFAULT ''
    `);
    await this.sql.query(`
      ALTER TABLE internal_os.receivables
        ADD COLUMN IF NOT EXISTS is_client_visible BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS client_notes TEXT NOT NULL DEFAULT ''
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.admin_preview_tokens (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        admin_email TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.feedback_ratings (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT NOT NULL REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        project_id BIGINT REFERENCES internal_os.projects(id) ON DELETE SET NULL,
        user_id BIGINT REFERENCES client_portal.users(id) ON DELETE SET NULL,
        author_email TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('delivery', 'support', 'platform', 'general')),
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await this.sql.query(`
      CREATE TABLE IF NOT EXISTS client_portal.announcements (
        id BIGSERIAL PRIMARY KEY,
        company_id BIGINT REFERENCES internal_os.companies(id) ON DELETE CASCADE,
        category TEXT NOT NULL DEFAULT 'news' CHECK (category IN ('news', 'release', 'maintenance', 'milestone')),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        published_by_email TEXT NOT NULL DEFAULT '',
        published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  }

  public async listCompanyPortalAccess(companyId: number) {
    await this.ensurePortalTables();
    const [members, invitations] = await Promise.all([
      this.sql.query(
        `SELECT m.id, u.email, u.full_name, m.role, m.status, u.last_login_at
         FROM client_portal.memberships m
         INNER JOIN client_portal.users u ON u.id = m.user_id
         WHERE m.company_id = $1
         ORDER BY m.id DESC`,
        [companyId]
      ),
      this.sql.query(
        `SELECT id, email, full_name, role, status, expires_at
         FROM client_portal.invitations
         WHERE company_id = $1
         ORDER BY id DESC LIMIT 30`,
        [companyId]
      ),
    ]);
    return { members, invitations };
  }

  public async createInvitation(
    input: { companyId: number; email: string; fullName?: string; role: string; projectIds?: number[] },
    actor: { id: number; email: string }
  ) {
    await this.ensurePortalTables();
    if (!Number.isInteger(input.companyId) || input.companyId <= 0) {
      throw new HttpDomainError(400, 'INVALID_COMPANY', 'Selecione uma empresa/cliente válida.');
    }
    const companyRows = await this.sql.query(
      `SELECT id, name FROM internal_os.companies WHERE id = $1 LIMIT 1`,
      [input.companyId],
    );
    if (!companyRows[0]) {
      throw new HttpDomainError(
        404,
        'COMPANY_NOT_FOUND',
        'Empresa/Cliente não encontrado.',
        'Cadastre o cliente em Clientes ou CRM antes de enviar o convite.',
      );
    }

    const requestedProjectIds = Array.from(
      new Set((input.projectIds || []).map(Number).filter((id) => Number.isInteger(id) && id > 0)),
    );
    let validProjects: Array<{ id: number; name: string }> = [];
    if (requestedProjectIds.length > 0) {
      const projRows = await this.sql.query(
        `SELECT id, name FROM internal_os.projects WHERE company_id = $1 AND id = ANY($2::bigint[])`,
        [input.companyId, requestedProjectIds],
      );
      validProjects = projRows.map((p) => ({ id: Number(p.id), name: String(p.name) }));
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const bytes = crypto.randomBytes(8);
    let rawCode = '';
    for (let i = 0; i < 8; i++) rawCode += alphabet[bytes[i] % alphabet.length];
    const activationCode = `YSD-${rawCode.slice(0, 4)}-${rawCode.slice(4, 8)}`;

    const expiresAt = new Date(Date.now() + 72 * 3600_000).toISOString();
    const rows = await this.sql.query(
      `INSERT INTO client_portal.invitations (
         company_id, email, full_name, role, project_ids, token_hash, activation_code_hash, status, invited_by_user_id, invited_by_email, expires_at
       ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'pending', $8, $9, $10::timestamptz)
       RETURNING id, expires_at`,
      [
        input.companyId,
        input.email.trim().toLowerCase(),
        (input.fullName || '').trim(),
        input.role || 'client_member',
        JSON.stringify(validProjects.map((p) => p.id)),
        hashToken(rawToken),
        hashToken(activationCode),
        actor.id,
        actor.email,
        expiresAt,
      ]
    );

    for (const proj of validProjects) {
      await this.sql.query(
        `INSERT INTO client_portal.project_access (
           company_id, project_id, is_enabled, public_name, external_status, updated_by_email
         ) VALUES ($1, $2, TRUE, $3, 'in_progress', $4)
         ON CONFLICT (project_id) DO UPDATE
           SET is_enabled = TRUE, updated_by_email = EXCLUDED.updated_by_email, updated_at = NOW()`,
        [input.companyId, proj.id, proj.name, actor.email],
      );
    }

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'portal_invitation',
      entityId: Number(rows[0].id),
      action: 'create',
      summary: { companyId: input.companyId, email: input.email, projectIds: validProjects.map((p) => p.id) },
    });
    const portalUrl = process.env.PORTAL_PUBLIC_URL?.trim() || 'https://portal.yesode.com';
    return {
      invitationId: Number(rows[0].id),
      activationCode,
      inviteUrl: `${portalUrl}/login?mode=activate&email=${encodeURIComponent(input.email.trim().toLowerCase())}`,
      expiresAt,
    };
  }

  public async setMembershipStatus(
    membershipId: number,
    status: 'active' | 'suspended' | 'revoked',
    actor: { id: number; email: string }
  ) {
    await this.ensurePortalTables();
    const rows = await this.sql.query(
      `UPDATE client_portal.memberships SET status = $2, updated_at = NOW() WHERE id = $1 RETURNING user_id`,
      [membershipId, status]
    );
    if (rows[0] && status !== 'active') {
      await this.sql.query(
        `UPDATE client_portal.users SET session_version = session_version + 1 WHERE id = $1`,
        [Number(rows[0].user_id)]
      );
    }
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'portal_membership',
      entityId: membershipId,
      action: `status_${status}`,
    });
  }

  public async upsertProjectAccess(
    input: {
      projectId: number;
      isEnabled: boolean;
      publicName?: string;
      publicSummary?: string;
      externalStatus?: string;
      nextSteps?: string;
    },
    actor: { id: number; email: string }
  ) {
    await this.ensurePortalTables();
    const proj = await this.sql.query(
      `SELECT company_id, name FROM internal_os.projects WHERE id = $1 LIMIT 1`,
      [input.projectId]
    );
    if (!proj[0]) {
      throw new HttpDomainError(
        404,
        'PROJECT_NOT_FOUND',
        'Projeto não encontrado.',
        'Selecione um projeto válido cadastrado em Projetos.',
      );
    }
    const companyId = Number(proj[0].company_id);
    await this.sql.query(
      `INSERT INTO client_portal.project_access (
         company_id, project_id, is_enabled, public_name, public_summary, external_status, next_steps, updated_by_email
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (project_id) DO UPDATE
         SET is_enabled = EXCLUDED.is_enabled,
             public_name = EXCLUDED.public_name,
             public_summary = EXCLUDED.public_summary,
             external_status = EXCLUDED.external_status,
             next_steps = EXCLUDED.next_steps,
             updated_by_email = EXCLUDED.updated_by_email,
             updated_at = NOW()`,
      [
        companyId,
        input.projectId,
        input.isEnabled,
        (input.publicName ?? String(proj[0].name)).trim(),
        (input.publicSummary ?? '').trim(),
        input.externalStatus || 'in_progress',
        (input.nextSteps ?? '').trim(),
        actor.email,
      ]
    );
  }

  public async publishProjectUpdate(
    input: { projectId: number; title: string; body: string; nextSteps?: string },
    actor: { id: number; email: string }
  ) {
    await this.ensurePortalTables();
    const proj = await this.sql.query(
      `SELECT company_id FROM internal_os.projects WHERE id = $1 LIMIT 1`,
      [input.projectId]
    );
    if (!proj[0]) {
      throw new HttpDomainError(
        404,
        'PROJECT_NOT_FOUND',
        'Projeto não encontrado.',
        'Selecione um projeto válido cadastrado em Projetos.',
      );
    }
    const rows = await this.sql.query(
      `INSERT INTO client_portal.project_updates (
         company_id, project_id, title, body, next_steps, publish_status,
         author_email, approved_by_email, approved_at, published_by_email, published_at
       ) VALUES ($1, $2, $3, $4, $5, 'published', $6, $6, NOW(), $6, NOW())
       RETURNING id`,
      [
        Number(proj[0].company_id),
        input.projectId,
        input.title.trim(),
        input.body.trim(),
        (input.nextSteps || '').trim(),
        actor.email,
      ]
    );
    return { id: Number(rows[0].id) };
  }

  public async listClientRequestsQueue() {
    await this.ensurePortalTables();
    return this.sql.query(
      `SELECT r.id, r.company_id, c.name AS company_name, c.legal_name, r.project_id,
              r.category, r.title, r.external_status, r.internal_priority,
              r.linked_task_id, r.created_by_email, r.updated_at
       FROM client_portal.requests r
       INNER JOIN internal_os.companies c ON c.id = r.company_id
       ORDER BY r.updated_at DESC, r.id DESC
       LIMIT 100`
    );
  }

  public async replyClientRequest(
    input: {
      requestId: number;
      body: string;
      visibility: 'external' | 'internal';
      externalStatus?: string;
    },
    actor: { id: number; email: string }
  ) {
    await this.ensurePortalTables();
    const rRows = await this.sql.query(
      `SELECT company_id FROM client_portal.requests WHERE id = $1 LIMIT 1`,
      [input.requestId]
    );
    if (!rRows[0]) throw new Error('Request not found.');
    await this.sql.query(
      `INSERT INTO client_portal.request_messages (
         request_id, company_id, author_type, author_email, visibility, body
       ) VALUES ($1, $2, 'team', $3, $4, $5)`,
      [input.requestId, Number(rRows[0].company_id), actor.email, input.visibility, input.body.trim()]
    );
    if (input.externalStatus) {
      await this.sql.query(
        `UPDATE client_portal.requests SET external_status = $2, updated_at = NOW() WHERE id = $1`,
        [input.requestId, input.externalStatus]
      );
    }
  }

  public async convertRequestToTask(requestId: number, actor: { id: number; email: string }) {
    await this.ensurePortalTables();
    const rRows = await this.sql.query(
      `SELECT id, project_id, title, description, internal_priority, linked_task_id
       FROM client_portal.requests WHERE id = $1 LIMIT 1`,
      [requestId]
    );
    if (!rRows[0]) throw new Error('Request not found.');
    const req = rRows[0];
    if (req.linked_task_id != null) return { taskId: Number(req.linked_task_id) };

    const tRows = await this.sql.query(
      `INSERT INTO internal_os.tasks (project_id, title, description, priority, status, created_by)
       VALUES ($1, $2, $3, $4, 'todo', $5) RETURNING id`,
      [
        req.project_id ?? null,
        `[Portal #${requestId}] ${String(req.title)}`,
        String(req.description),
        String(req.internal_priority || 'medium'),
        actor.id,
      ]
    );
    const taskId = Number(tRows[0].id);
    await this.sql.query(
      `UPDATE client_portal.requests SET linked_task_id = $2, external_status = 'in_progress', updated_at = NOW() WHERE id = $1`,
      [requestId, taskId]
    );
    return { taskId };
  }

  public async createAdminPreviewToken(
    companyId: number,
    actor: { id: number; email: string }
  ): Promise<{ previewUrl: string; expiresAt: string; companyName: string }> {
    await this.ensurePortalTables();
    if (!Number.isInteger(companyId) || companyId <= 0) {
      throw new HttpDomainError(400, 'INVALID_COMPANY', 'Selecione uma empresa/cliente válida.');
    }
    const companyRows = await this.sql.query(
      `SELECT id, COALESCE(NULLIF(name, ''), legal_name, 'Empresa #' || id::text) AS display_name
       FROM internal_os.companies
       WHERE id = $1
       LIMIT 1`,
      [companyId]
    );
    if (!companyRows[0]) {
      throw new HttpDomainError(404, 'COMPANY_NOT_FOUND', 'Empresa/Cliente não encontrado.');
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    await this.sql.query(
      `INSERT INTO client_portal.admin_preview_tokens (company_id, admin_email, token_hash, expires_at)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [companyId, actor.email.trim().toLowerCase(), hashToken(rawToken), expiresAt]
    );

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'portal_admin_preview_issue',
      entityType: 'company',
      entityId: companyId,
      summary: { companyName: String(companyRows[0].display_name) },
    });

    const portalOrigin = process.env.PORTAL_PUBLIC_URL?.trim() || 'https://portal.yesode.com';
    return {
      previewUrl: `${portalOrigin}/admin-preview?token=${encodeURIComponent(rawToken)}`,
      expiresAt,
      companyName: String(companyRows[0].display_name),
    };
  }

  public async createAnnouncement(
    input: { companyId?: number | null; category?: string; title: string; body: string },
    actor: { id: number; email: string }
  ): Promise<{ id: number }> {
    await this.ensurePortalTables();
    const title = input.title.trim();
    const body = input.body.trim();
    if (title.length < 3 || body.length < 5) {
      throw new HttpDomainError(400, 'INVALID_ANNOUNCEMENT', 'Informe título (mín. 3) e conteúdo (mín. 5) da notícia.');
    }
    const category = ['news', 'release', 'maintenance', 'milestone'].includes(input.category || '')
      ? String(input.category)
      : 'news';
    const companyId = input.companyId && Number(input.companyId) > 0 ? Number(input.companyId) : null;

    if (companyId !== null) {
      const cRows = await this.sql.query(`SELECT id FROM internal_os.companies WHERE id = $1 LIMIT 1`, [companyId]);
      if (!cRows[0]) {
        throw new HttpDomainError(404, 'COMPANY_NOT_FOUND', 'Empresa/Cliente não encontrado.');
      }
    }

    const rows = await this.sql.query(
      `INSERT INTO client_portal.announcements (company_id, category, title, body, published_by_email, published_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id`,
      [companyId, category, title, body, actor.email]
    );

    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: 'portal_announcement_create',
      entityType: 'announcement',
      entityId: Number(rows[0].id),
      summary: { companyId, category, title },
    });

    return { id: Number(rows[0].id) };
  }

  public async listAnnouncements() {
    await this.ensurePortalTables();
    return this.sql.query(
      `SELECT a.id, a.company_id, COALESCE(c.name, 'Comunicado Geral (Todos os Clientes)') AS company_name,
              a.category, a.title, a.body, a.published_by_email, a.published_at
       FROM client_portal.announcements a
       LEFT JOIN internal_os.companies c ON c.id = a.company_id
       ORDER BY a.published_at DESC, a.id DESC
       LIMIT 50`
    );
  }

  public async listFeedbackRatings() {
    await this.ensurePortalTables();
    return this.sql.query(
      `SELECT f.id, f.company_id, c.name AS company_name, f.project_id, p.name AS project_name,
              f.author_email, f.category, f.rating, f.comment, f.created_at
       FROM client_portal.feedback_ratings f
       INNER JOIN internal_os.companies c ON c.id = f.company_id
       LEFT JOIN internal_os.projects p ON p.id = f.project_id
       ORDER BY f.created_at DESC, f.id DESC
       LIMIT 100`
    );
  }
}
