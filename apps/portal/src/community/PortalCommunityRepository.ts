import type { PortalSqlRunner } from '../db/PortalDb.ts';
import { PortalAuditService } from '../db/PortalDb.ts';
import type { PortalRole } from '../security/PortalAuthGuard.ts';
import { canPortalUserWrite } from '../security/PortalAuthGuard.ts';

export type FeedbackCategory = 'delivery' | 'support' | 'platform' | 'general';

export interface PortalFeedbackDto {
  id: number;
  projectId: number | null;
  projectName: string | null;
  authorEmail: string;
  category: FeedbackCategory;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PortalNewsItemDto {
  id: string;
  source: 'announcement' | 'project_update';
  category: string;
  title: string;
  body: string;
  projectId: number | null;
  projectName: string | null;
  isGlobal: boolean;
  publishedBy: string;
  publishedAt: string;
}

export interface PortalConsolidatedDeliverableDto {
  deliverableId: number;
  projectId: number;
  projectName: string;
  title: string;
  versionId: number;
  versionNumber: number;
  originalFilename: string;
  publishedAt: string | null;
  latestDecision: string | null;
  needsApproval: boolean;
}

export class PortalCommunityRepository {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async listFeedback(companyId: number): Promise<PortalFeedbackDto[]> {
    const rows = await this.sql.query(
      `SELECT f.id, f.project_id, COALESCE(NULLIF(pa.public_name, ''), p.name) AS project_name,
              f.author_email, f.category, f.rating, f.comment, f.created_at
       FROM client_portal.feedback_ratings f
       LEFT JOIN internal_os.projects p ON p.id = f.project_id
       LEFT JOIN client_portal.project_access pa ON pa.project_id = f.project_id
       WHERE f.company_id = $1
       ORDER BY f.created_at DESC, f.id DESC
       LIMIT 100`,
      [companyId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      projectId: r.project_id != null ? Number(r.project_id) : null,
      projectName: r.project_name ? String(r.project_name) : null,
      authorEmail: String(r.author_email),
      category: String(r.category) as FeedbackCategory,
      rating: Number(r.rating),
      comment: String(r.comment || ''),
      createdAt: String(r.created_at),
    }));
  }

  public async submitFeedback(
    companyId: number,
    userId: number | null,
    authorEmail: string,
    role: PortalRole,
    input: {
      projectId?: number | null;
      category: FeedbackCategory;
      rating: number;
      comment: string;
    },
    isAdminPreview = false
  ): Promise<{ id: number }> {
    if (!canPortalUserWrite(role)) {
      throw new Error('Seu perfil possui acesso apenas de visualização.');
    }
    const rating = Math.round(Number(input.rating));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Selecione uma nota entre 1 e 5 estrelas.');
    }
    const category: FeedbackCategory = ['delivery', 'support', 'platform', 'general'].includes(
      input.category
    )
      ? input.category
      : 'general';
    const comment = input.comment.trim();
    if (comment.length < 3) {
      throw new Error('Escreva um comentário curto sobre a sua avaliação (mín. 3 caracteres).');
    }

    let validProjectId: number | null = null;
    if (input.projectId != null && Number.isFinite(input.projectId) && input.projectId > 0) {
      const pRows = await this.sql.query(
        `SELECT project_id FROM client_portal.project_access
         WHERE company_id = $1 AND project_id = $2 AND is_enabled = TRUE
         LIMIT 1`,
        [companyId, input.projectId]
      );
      if (pRows[0]) {
        validProjectId = Number(pRows[0].project_id);
      }
    }

    // Admin preview user IDs come from public.observatory_admin_users, not client_portal.users
    const safeUserId = isAdminPreview ? null : userId;

    const rows = await this.sql.query(
      `INSERT INTO client_portal.feedback_ratings (
         company_id, project_id, user_id, author_email, category, rating, comment
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [companyId, validProjectId, safeUserId, authorEmail, category, rating, comment]
    );

    const feedbackId = Number(rows[0].id);
    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: isAdminPreview ? 'console_user' : 'portal_user',
      actorId: userId,
      actorEmail: authorEmail,
      entityType: 'feedback',
      entityId: feedbackId,
      action: 'create',
      summary: { category, rating },
    });

    return { id: feedbackId };
  }

  public async listNewsFeed(companyId: number): Promise<PortalNewsItemDto[]> {
    const [annRows, updateRows] = await Promise.all([
      this.sql.query(
        `SELECT id, company_id, category, title, body, published_by_email, published_at
         FROM client_portal.announcements
         WHERE company_id IS NULL OR company_id = $1
         ORDER BY published_at DESC, id DESC
         LIMIT 40`,
        [companyId]
      ),
      this.sql.query(
        `SELECT u.id, u.project_id, COALESCE(NULLIF(pa.public_name, ''), p.name) AS project_name,
                u.title, u.body, u.published_by_email, u.published_at
         FROM client_portal.project_updates u
         INNER JOIN client_portal.project_access pa ON pa.project_id = u.project_id
         INNER JOIN internal_os.projects p ON p.id = u.project_id
         WHERE u.company_id = $1
           AND pa.company_id = $1
           AND pa.is_enabled = TRUE
           AND u.publish_status = 'published'
         ORDER BY u.published_at DESC NULLS LAST, u.id DESC
         LIMIT 40`,
        [companyId]
      ),
    ]);

    const items: PortalNewsItemDto[] = [
      ...annRows.map((a) => ({
        id: `ann-${Number(a.id)}`,
        source: 'announcement' as const,
        category: String(a.category || 'news'),
        title: String(a.title),
        body: String(a.body),
        projectId: null,
        projectName: null,
        isGlobal: a.company_id == null,
        publishedBy: String(a.published_by_email || 'Equipe Yesode'),
        publishedAt: String(a.published_at),
      })),
      ...updateRows.map((u) => ({
        id: `upd-${Number(u.id)}`,
        source: 'project_update' as const,
        category: 'project_update',
        title: String(u.title),
        body: String(u.body),
        projectId: Number(u.project_id),
        projectName: String(u.project_name || ''),
        isGlobal: false,
        publishedBy: String(u.published_by_email || 'Engenharia Yesode'),
        publishedAt: String(u.published_at || ''),
      })),
    ];

    items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    return items;
  }

  public async listAllCompanyDeliverables(
    companyId: number
  ): Promise<PortalConsolidatedDeliverableDto[]> {
    const rows = await this.sql.query(
      `SELECT DISTINCT ON (d.id)
              d.id AS deliverable_id,
              d.project_id,
              COALESCE(NULLIF(pa.public_name, ''), p.name) AS project_name,
              d.title,
              v.id AS version_id,
              v.version_number,
              v.original_filename,
              v.published_at,
              (
                SELECT r.decision
                FROM client_portal.deliverable_reviews r
                WHERE r.version_id = v.id AND r.company_id = $1
                ORDER BY r.created_at DESC
                LIMIT 1
              ) AS latest_decision
       FROM client_portal.deliverables d
       INNER JOIN client_portal.project_access pa ON pa.project_id = d.project_id
       INNER JOIN internal_os.projects p ON p.id = d.project_id
       INNER JOIN client_portal.deliverable_versions v ON v.deliverable_id = d.id
       WHERE d.company_id = $1
         AND pa.company_id = $1
         AND pa.is_enabled = TRUE
         AND v.company_id = $1
         AND v.publish_status = 'published'
       ORDER BY d.id DESC, v.version_number DESC
       LIMIT 50`,
      [companyId]
    );

    return rows.map((r) => {
      const latestDecision = r.latest_decision ? String(r.latest_decision) : null;
      return {
        deliverableId: Number(r.deliverable_id),
        projectId: Number(r.project_id),
        projectName: String(r.project_name || ''),
        title: String(r.title),
        versionId: Number(r.version_id),
        versionNumber: Number(r.version_number),
        originalFilename: String(r.original_filename),
        publishedAt: r.published_at ? String(r.published_at) : null,
        latestDecision,
        needsApproval: latestDecision !== 'approved',
      };
    });
  }
}
