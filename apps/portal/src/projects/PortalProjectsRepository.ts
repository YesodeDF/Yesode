import type { PortalSqlRunner } from '../db/PortalDb.ts';
import { PortalAuditService } from '../db/PortalDb.ts';

export interface PortalProjectDto {
  id: number;
  name: string;
  summary: string;
  externalStatus: string;
  nextSteps: string;
  startDate: string | null;
  targetEndDate: string | null;
  updatedAt: string;
}

export interface PortalMilestoneDto {
  id: number;
  title: string;
  dueDate: string | null;
  status: string;
  completedAt: string | null;
}

export interface PortalProjectUpdateDto {
  id: number;
  projectId: number;
  title: string;
  body: string;
  nextSteps: string;
  publishedAt: string | null;
}

export class PortalProjectsRepository {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async listClientProjects(companyId: number): Promise<PortalProjectDto[]> {
    const rows = await this.sql.query(
      `SELECT p.id,
              COALESCE(NULLIF(pa.public_name, ''), p.name) AS display_name,
              pa.public_summary,
              pa.external_status,
              pa.next_steps,
              p.start_date,
              p.target_end_date,
              pa.updated_at
       FROM client_portal.project_access pa
       INNER JOIN internal_os.projects p ON p.id = pa.project_id
       WHERE pa.company_id = $1
         AND p.company_id = $1
         AND pa.is_enabled = TRUE
       ORDER BY pa.updated_at DESC, p.id DESC`,
      [companyId]
    );

    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.display_name),
      summary: String(r.public_summary || ''),
      externalStatus: String(r.external_status),
      nextSteps: String(r.next_steps || ''),
      startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
      targetEndDate: r.target_end_date ? String(r.target_end_date).slice(0, 10) : null,
      updatedAt: String(r.updated_at),
    }));
  }

  public async getClientProjectDetail(
    companyId: number,
    projectId: number
  ): Promise<{
    project: PortalProjectDto;
    milestones: PortalMilestoneDto[];
    updates: PortalProjectUpdateDto[];
  } | null> {
    const projRows = await this.sql.query(
      `SELECT p.id,
              COALESCE(NULLIF(pa.public_name, ''), p.name) AS display_name,
              pa.public_summary,
              pa.external_status,
              pa.next_steps,
              p.start_date,
              p.target_end_date,
              pa.updated_at
       FROM client_portal.project_access pa
       INNER JOIN internal_os.projects p ON p.id = pa.project_id
       WHERE pa.company_id = $1
         AND p.company_id = $1
         AND pa.project_id = $2
         AND pa.is_enabled = TRUE
       LIMIT 1`,
      [companyId, projectId]
    );
    if (!projRows[0]) return null;

    const [milestoneRows, updateRows] = await Promise.all([
      this.sql.query(
        `SELECT id, title, due_date, status, completed_at
         FROM internal_os.milestones
         WHERE project_id = $1
         ORDER BY due_date ASC NULLS LAST, id ASC`,
        [projectId]
      ),
      this.sql.query(
        `SELECT id, project_id, title, body, next_steps, published_at
         FROM client_portal.project_updates
         WHERE company_id = $1
           AND project_id = $2
           AND publish_status = 'published'
         ORDER BY published_at DESC NULLS LAST, id DESC`,
        [companyId, projectId]
      ),
    ]);

    const r = projRows[0];
    return {
      project: {
        id: Number(r.id),
        name: String(r.display_name),
        summary: String(r.public_summary || ''),
        externalStatus: String(r.external_status),
        nextSteps: String(r.next_steps || ''),
        startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
        targetEndDate: r.target_end_date ? String(r.target_end_date).slice(0, 10) : null,
        updatedAt: String(r.updated_at),
      },
      milestones: milestoneRows.map((m) => ({
        id: Number(m.id),
        title: String(m.title),
        dueDate: m.due_date ? String(m.due_date).slice(0, 10) : null,
        status: String(m.status),
        completedAt: m.completed_at ? String(m.completed_at) : null,
      })),
      updates: updateRows.map((u) => ({
        id: Number(u.id),
        projectId: Number(u.project_id),
        title: String(u.title),
        body: String(u.body),
        nextSteps: String(u.next_steps || ''),
        publishedAt: u.published_at ? String(u.published_at) : null,
      })),
    };
  }

  public async listRecentPublishedUpdates(companyId: number, limit = 10): Promise<PortalProjectUpdateDto[]> {
    const rows = await this.sql.query(
      `SELECT u.id, u.project_id, u.title, u.body, u.next_steps, u.published_at
       FROM client_portal.project_updates u
       INNER JOIN client_portal.project_access pa ON pa.project_id = u.project_id
       WHERE u.company_id = $1
         AND pa.company_id = $1
         AND pa.is_enabled = TRUE
         AND u.publish_status = 'published'
       ORDER BY u.published_at DESC NULLS LAST, u.id DESC
       LIMIT $2`,
      [companyId, limit]
    );
    return rows.map((u) => ({
      id: Number(u.id),
      projectId: Number(u.project_id),
      title: String(u.title),
      body: String(u.body),
      nextSteps: String(u.next_steps || ''),
      publishedAt: u.published_at ? String(u.published_at) : null,
    }));
  }

  // --- Console Operations (Explicit Publication Flow) ---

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
  ): Promise<void> {
    const proj = await this.sql.query(
      `SELECT company_id, name FROM internal_os.projects WHERE id = $1 LIMIT 1`,
      [input.projectId]
    );
    if (!proj[0]) throw new Error('Project not found.');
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

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'project_access',
      entityId: input.projectId,
      action: input.isEnabled ? 'enable' : 'disable',
    });
  }

  public async createProjectUpdateDraft(
    input: { projectId: number; title: string; body: string; nextSteps?: string },
    actor: { id: number; email: string }
  ): Promise<{ id: number; companyId: number; publishStatus: string }> {
    const proj = await this.sql.query(
      `SELECT company_id FROM internal_os.projects WHERE id = $1 LIMIT 1`,
      [input.projectId]
    );
    if (!proj[0]) throw new Error('Project not found.');
    const companyId = Number(proj[0].company_id);

    const rows = await this.sql.query(
      `INSERT INTO client_portal.project_updates (
         company_id, project_id, title, body, next_steps, publish_status, author_email
       ) VALUES ($1, $2, $3, $4, $5, 'draft', $6)
       RETURNING id, publish_status`,
      [
        companyId,
        input.projectId,
        input.title.trim(),
        input.body.trim(),
        (input.nextSteps || '').trim(),
        actor.email,
      ]
    );

    return {
      id: Number(rows[0].id),
      companyId,
      publishStatus: String(rows[0].publish_status),
    };
  }

  public async transitionProjectUpdateStatus(
    updateId: number,
    targetStatus: 'approved_for_client' | 'published' | 'withdrawn',
    actor: { id: number; email: string }
  ): Promise<{ id: number; companyId: number; projectId: number; title: string; publishStatus: string }> {
    const rows = await this.sql.query(
      `UPDATE client_portal.project_updates
       SET publish_status = $2,
           approved_by_email = CASE WHEN $2 IN ('approved_for_client', 'published') THEN COALESCE(approved_by_email, $3) ELSE approved_by_email END,
           approved_at = CASE WHEN $2 IN ('approved_for_client', 'published') THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
           published_by_email = CASE WHEN $2 = 'published' THEN $3 ELSE published_by_email END,
           published_at = CASE WHEN $2 = 'published' THEN NOW() ELSE published_at END,
           withdrawn_at = CASE WHEN $2 = 'withdrawn' THEN NOW() ELSE withdrawn_at END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, company_id, project_id, title, publish_status`,
      [updateId, targetStatus, actor.email]
    );
    if (!rows[0]) throw new Error('Project update not found.');

    const row = rows[0];
    await PortalAuditService.record(this.sql, {
      companyId: Number(row.company_id),
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'project_update',
      entityId: updateId,
      action: `status_${targetStatus}`,
    });

    return {
      id: Number(row.id),
      companyId: Number(row.company_id),
      projectId: Number(row.project_id),
      title: String(row.title),
      publishStatus: String(row.publish_status),
    };
  }

  public async listProjectPortalStateForConsole(projectId: number): Promise<{
    access: {
      isEnabled: boolean;
      publicName: string;
      publicSummary: string;
      externalStatus: string;
      nextSteps: string;
    } | null;
    updates: Array<{
      id: number;
      title: string;
      body: string;
      nextSteps: string;
      publishStatus: string;
      publishedAt: string | null;
    }>;
  }> {
    const [aRows, uRows] = await Promise.all([
      this.sql.query(
        `SELECT is_enabled, public_name, public_summary, external_status, next_steps
         FROM client_portal.project_access WHERE project_id = $1 LIMIT 1`,
        [projectId]
      ),
      this.sql.query(
        `SELECT id, title, body, next_steps, publish_status, published_at
         FROM client_portal.project_updates WHERE project_id = $1 ORDER BY id DESC`,
        [projectId]
      ),
    ]);

    return {
      access: aRows[0]
        ? {
            isEnabled: Boolean(aRows[0].is_enabled),
            publicName: String(aRows[0].public_name || ''),
            publicSummary: String(aRows[0].public_summary || ''),
            externalStatus: String(aRows[0].external_status),
            nextSteps: String(aRows[0].next_steps || ''),
          }
        : null,
      updates: uRows.map((u) => ({
        id: Number(u.id),
        title: String(u.title),
        body: String(u.body),
        nextSteps: String(u.next_steps || ''),
        publishStatus: String(u.publish_status),
        publishedAt: u.published_at ? String(u.published_at) : null,
      })),
    };
  }
}
