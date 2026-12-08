import {
  normalizePagination,
  resolveUnitOfWork,
  type InternalSqlRunner,
  type PaginatedResult,
} from '../internal-os/InternalOsDb.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';
import {
  assertProjectTransition,
  type ProjectStatus,
  type TaskStatus,
} from './domain/Project.ts';

export type { ProjectStatus, TaskStatus };

export interface ProjectRecord {
  id: number;
  companyId: number;
  companyName?: string;
  opportunityId: number | null;
  contractId: number | null;
  name: string;
  scopeSummary: string;
  ownerUserId: number | null;
  status: ProjectStatus;
  priority: string;
  startDate: string | null;
  targetEndDate: string | null;
  createdAt: string;
}

export interface TaskRecord {
  id: number;
  projectId: number | null;
  projectName?: string | null;
  milestoneId: number | null;
  title: string;
  description: string;
  assigneeUserId: number | null;
  priority: string;
  status: TaskStatus;
  dueDate: string | null;
  blockedReason: string | null;
  isOverdue?: boolean;
  createdAt: string;
}

export class ProjectsRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async listProjects(params: {
    status?: string;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<ProjectRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.status?.trim()) {
      values.push(params.status.trim());
      where.push(`p.status = $${values.length}`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.projects p ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT p.*, co.name AS company_name
       FROM internal_os.projects p
       JOIN internal_os.companies co ON co.id = p.company_id
       ${whereSql}
       ORDER BY p.updated_at DESC, p.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        companyId: Number(r.company_id),
        companyName: String(r.company_name),
        opportunityId: r.opportunity_id != null ? Number(r.opportunity_id) : null,
        contractId: r.contract_id != null ? Number(r.contract_id) : null,
        name: String(r.name),
        scopeSummary: String(r.scope_summary || ''),
        ownerUserId: r.owner_user_id != null ? Number(r.owner_user_id) : null,
        status: String(r.status) as ProjectStatus,
        priority: String(r.priority || 'medium'),
        startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
        targetEndDate: r.target_end_date ? String(r.target_end_date).slice(0, 10) : null,
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
    };
  }

  public async createProject(
    input: {
      companyId: number;
      opportunityId?: number | null;
      contractId?: number | null;
      name: string;
      scopeSummary?: string;
      status?: ProjectStatus;
      priority?: string;
      startDate?: string | null;
      targetEndDate?: string | null;
    },
    actor: { id: number; email: string }
  ): Promise<ProjectRecord> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.projects (
         company_id, opportunity_id, contract_id, name, scope_summary,
         owner_user_id, status, priority, start_date, target_end_date, created_by, updated_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $6, $6)
       RETURNING *`,
      [
        input.companyId,
        input.opportunityId ?? null,
        input.contractId ?? null,
        input.name.trim(),
        input.scopeSummary || '',
        actor.id,
        input.status || 'planned',
        input.priority || 'medium',
        input.startDate || null,
        input.targetEndDate || null,
      ]
    );
    const r = rows[0];
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'project',
      entityId: Number(r.id),
      action: 'create',
      summary: { name: String(r.name), companyId: Number(r.company_id) },
    });
    return {
      id: Number(r.id),
      companyId: Number(r.company_id),
      opportunityId: r.opportunity_id != null ? Number(r.opportunity_id) : null,
      contractId: r.contract_id != null ? Number(r.contract_id) : null,
      name: String(r.name),
      scopeSummary: String(r.scope_summary || ''),
      ownerUserId: r.owner_user_id != null ? Number(r.owner_user_id) : null,
      status: String(r.status) as ProjectStatus,
      priority: String(r.priority),
      startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
      targetEndDate: r.target_end_date ? String(r.target_end_date).slice(0, 10) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  public async recordProjectUpdate(
    projectId: number,
    input: {
      status?: ProjectStatus;
      scopeSummary?: string;
      kind: 'status' | 'blocker' | 'scope_change';
      summary: string;
    },
    actor: { id: number; email: string },
  ): Promise<void> {
    const uow = resolveUnitOfWork(this.sql);
    await uow.execute(async (tx) => {
      if (input.status) {
        const currentRows = await tx.query(
          `SELECT status FROM internal_os.projects WHERE id = $1 LIMIT 1 FOR UPDATE`,
          [projectId],
        );
        if (!currentRows[0]) throw new Error('Project not found.');
        assertProjectTransition(String(currentRows[0].status) as ProjectStatus, input.status);
      }

      if (input.status || input.scopeSummary !== undefined) {
        await tx.query(
          `UPDATE internal_os.projects
           SET status = COALESCE($2, status),
               scope_summary = COALESCE($3, scope_summary),
               updated_by = $4,
               updated_at = NOW()
           WHERE id = $1`,
          [projectId, input.status || null, input.scopeSummary ?? null, actor.id],
        );
      }
      await tx.query(
        `INSERT INTO internal_os.project_updates (project_id, kind, summary, actor_user_id, actor_email)
         VALUES ($1, $2, $3, $4, $5)`,
        [projectId, input.kind, input.summary.trim(), actor.id, actor.email],
      );
      await AuditLogService.record(tx, {
        actorUserId: actor.id,
        actorEmail: actor.email,
        entityType: 'project',
        entityId: projectId,
        action: input.kind,
        summary: { summary: input.summary.trim(), status: input.status || null },
      });
    });
  }

  public async createMilestone(
    projectId: number,
    input: { title: string; dueDate?: string | null }
  ): Promise<Record<string, unknown>> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.milestones (project_id, title, due_date)
       VALUES ($1, $2, $3) RETURNING *`,
      [projectId, input.title.trim(), input.dueDate || null]
    );
    return rows[0];
  }

  public async listTasks(params: {
    projectId?: number;
    onlyOverdue?: boolean;
    page?: unknown;
    pageSize?: unknown;
  }): Promise<PaginatedResult<TaskRecord>> {
    const { page, pageSize, offset } = normalizePagination(params.page, params.pageSize);
    const where: string[] = [];
    const values: unknown[] = [];

    if (params.projectId) {
      values.push(params.projectId);
      where.push(`t.project_id = $${values.length}`);
    }
    if (params.onlyOverdue) {
      where.push(`t.due_date < CURRENT_DATE AND t.status NOT IN ('done', 'cancelled')`);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRows = await this.sql.query(
      `SELECT COUNT(*)::int AS total FROM internal_os.tasks t ${whereSql}`,
      values
    );
    const total = Number(countRows[0]?.total || 0);
    const listValues = [...values, pageSize, offset];

    const rows = await this.sql.query(
      `SELECT t.*, p.name AS project_name,
              (t.due_date IS NOT NULL AND t.due_date < CURRENT_DATE AND t.status NOT IN ('done', 'cancelled')) AS is_overdue
       FROM internal_os.tasks t
       LEFT JOIN internal_os.projects p ON p.id = t.project_id
       ${whereSql}
       ORDER BY t.due_date ASC NULLS LAST, t.id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues
    );

    return {
      total,
      page,
      pageSize,
      items: rows.map((r) => ({
        id: Number(r.id),
        projectId: r.project_id != null ? Number(r.project_id) : null,
        projectName: r.project_name ? String(r.project_name) : null,
        milestoneId: r.milestone_id != null ? Number(r.milestone_id) : null,
        title: String(r.title),
        description: String(r.description || ''),
        assigneeUserId: r.assignee_user_id != null ? Number(r.assignee_user_id) : null,
        priority: String(r.priority || 'medium'),
        status: String(r.status) as TaskStatus,
        dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
        blockedReason: r.blocked_reason ? String(r.blocked_reason) : null,
        isOverdue: Boolean(r.is_overdue),
        createdAt: new Date(String(r.created_at)).toISOString(),
      })),
    };
  }

  public async createTask(
    input: {
      projectId?: number | null;
      milestoneId?: number | null;
      title: string;
      description?: string;
      assigneeUserId?: number | null;
      priority?: string;
      dueDate?: string | null;
    },
    actor: { id: number; email: string }
  ): Promise<TaskRecord> {
    const rows = await this.sql.query(
      `INSERT INTO internal_os.tasks (
         project_id, milestone_id, title, description, assignee_user_id, priority, due_date, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        input.projectId ?? null,
        input.milestoneId ?? null,
        input.title.trim(),
        input.description || '',
        input.assigneeUserId ?? actor.id,
        input.priority || 'medium',
        input.dueDate || null,
        actor.id,
      ]
    );
    const r = rows[0];
    return {
      id: Number(r.id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      milestoneId: r.milestone_id != null ? Number(r.milestone_id) : null,
      title: String(r.title),
      description: String(r.description || ''),
      assigneeUserId: r.assignee_user_id != null ? Number(r.assignee_user_id) : null,
      priority: String(r.priority),
      status: String(r.status) as TaskStatus,
      dueDate: r.due_date ? String(r.due_date).slice(0, 10) : null,
      blockedReason: r.blocked_reason ? String(r.blocked_reason) : null,
      createdAt: new Date(String(r.created_at)).toISOString(),
    };
  }

  public async updateTaskStatus(
    taskId: number,
    status: TaskStatus,
    blockedReason: string | null,
    actor: { id: number; email: string }
  ): Promise<void> {
    await this.sql.query(
      `UPDATE internal_os.tasks
       SET status = $2, blocked_reason = $3, updated_at = NOW()
       WHERE id = $1`,
      [taskId, status, blockedReason]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'task',
      entityId: taskId,
      action: 'status_change',
      summary: { status, blockedReason },
    });
  }
}
