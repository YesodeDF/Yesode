import type { PortalSqlRunner } from '../db/PortalDb.ts';
import { PortalAuditService } from '../db/PortalDb.ts';
import type { PortalRole } from '../security/PortalAuthGuard.ts';
import { canPortalUserWrite } from '../security/PortalAuthGuard.ts';
import {
  validateDeliverableFile,
  type PortalStorageProvider,
} from '../storage/PortalStorageProvider.ts';

export interface PortalDeliverableDto {
  deliverableId: number;
  projectId: number;
  title: string;
  description: string;
  activeVersion: {
    versionId: number;
    versionNumber: number;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    notes: string;
    publishedAt: string | null;
  };
  reviews: Array<{
    id: number;
    versionId: number;
    userEmail: string;
    decision: string;
    commentText: string;
    createdAt: string;
  }>;
}

export class PortalDeliverablesRepository {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async listClientDeliverables(
    companyId: number,
    projectId: number
  ): Promise<PortalDeliverableDto[]> {
    const accessRows = await this.sql.query(
      `SELECT 1 FROM client_portal.project_access
       WHERE company_id = $1 AND project_id = $2 AND is_enabled = TRUE
       LIMIT 1`,
      [companyId, projectId]
    );
    if (!accessRows[0]) return [];

    const versionRows = await this.sql.query(
      `SELECT d.id AS deliverable_id, d.project_id, d.title, d.description,
              v.id AS version_id, v.version_number, v.original_filename, v.mime_type,
              v.size_bytes, v.checksum_sha256, v.notes, v.published_at
       FROM client_portal.deliverables d
       INNER JOIN client_portal.deliverable_versions v ON v.deliverable_id = d.id
       WHERE d.company_id = $1
         AND d.project_id = $2
         AND v.company_id = $1
         AND v.publish_status = 'published'
       ORDER BY d.id DESC, v.version_number DESC`,
      [companyId, projectId]
    );

    const latestByDeliverable = new Map<number, (typeof versionRows)[number]>();
    for (const row of versionRows) {
      const dId = Number(row.deliverable_id);
      if (!latestByDeliverable.has(dId)) {
        latestByDeliverable.set(dId, row);
      }
    }

    const result: PortalDeliverableDto[] = [];
    for (const row of latestByDeliverable.values()) {
      const versionId = Number(row.version_id);
      const revRows = await this.sql.query(
        `SELECT id, version_id, user_email, decision, comment_text, created_at
         FROM client_portal.deliverable_reviews
         WHERE version_id = $1 AND company_id = $2
         ORDER BY created_at DESC`,
        [versionId, companyId]
      );
      result.push({
        deliverableId: Number(row.deliverable_id),
        projectId: Number(row.project_id),
        title: String(row.title),
        description: String(row.description || ''),
        activeVersion: {
          versionId,
          versionNumber: Number(row.version_number),
          originalFilename: String(row.original_filename),
          mimeType: String(row.mime_type),
          sizeBytes: Number(row.size_bytes),
          checksumSha256: String(row.checksum_sha256),
          notes: String(row.notes || ''),
          publishedAt: row.published_at ? String(row.published_at) : null,
        },
        reviews: revRows.map((rv) => ({
          id: Number(rv.id),
          versionId: Number(rv.version_id),
          userEmail: String(rv.user_email),
          decision: String(rv.decision),
          commentText: String(rv.comment_text || ''),
          createdAt: String(rv.created_at),
        })),
      });
    }
    return result;
  }

  public async getSignedDownloadForClient(
    companyId: number,
    userId: number,
    userEmail: string,
    versionId: number,
    storage: PortalStorageProvider
  ): Promise<{ url: string; expiresAt: string; filename: string }> {
    const rows = await this.sql.query(
      `SELECT v.id, v.storage_key, v.original_filename
       FROM client_portal.deliverable_versions v
       INNER JOIN client_portal.project_access pa ON pa.project_id = v.project_id
       WHERE v.id = $1
         AND v.company_id = $2
         AND pa.company_id = $2
         AND pa.is_enabled = TRUE
         AND v.publish_status = 'published'
       LIMIT 1`,
      [versionId, companyId]
    );
    if (!rows[0]) {
      throw new Error('Deliverable version not found or not accessible.');
    }

    const storageKey = String(rows[0].storage_key);
    const filename = String(rows[0].original_filename);
    const signed = await storage.getSignedDownloadUrl({
      versionId,
      companyId,
      storageKey,
      filename,
    });

    await this.sql.query(
      `INSERT INTO client_portal.deliverable_downloads (version_id, company_id, user_id, user_email)
       VALUES ($1, $2, $3, $4)`,
      [versionId, companyId, userId, userEmail]
    );

    return { url: signed.url, expiresAt: signed.expiresAt, filename };
  }

  public async submitReview(
    companyId: number,
    userId: number,
    userEmail: string,
    role: PortalRole,
    input: {
      versionId: number;
      decision: 'approved' | 'revision_requested' | 'comment';
      commentText?: string;
      statementText?: string;
      idempotencyKey?: string;
      requestScopeChange?: boolean;
    }
  ): Promise<{ reviewId: number; scopeChangeRequestId?: number }> {
    if (!canPortalUserWrite(role)) {
      throw new Error('FORBIDDEN: viewer role cannot review deliverables.');
    }

    if (input.idempotencyKey) {
      const existing = await this.sql.query(
        `SELECT id FROM client_portal.deliverable_reviews WHERE idempotency_key = $1 AND company_id = $2 LIMIT 1`,
        [input.idempotencyKey, companyId]
      );
      if (existing[0]) {
        return { reviewId: Number(existing[0].id) };
      }
    }

    const verRows = await this.sql.query(
      `SELECT v.id, v.deliverable_id, v.project_id, v.version_number, d.title
       FROM client_portal.deliverable_versions v
       INNER JOIN client_portal.deliverables d ON d.id = v.deliverable_id
       INNER JOIN client_portal.project_access pa ON pa.project_id = v.project_id
       WHERE v.id = $1
         AND v.company_id = $2
         AND pa.company_id = $2
         AND pa.is_enabled = TRUE
         AND v.publish_status = 'published'
       LIMIT 1`,
      [input.versionId, companyId]
    );
    if (!verRows[0]) {
      throw new Error('Deliverable version not found or not published.');
    }

    const ver = verRows[0];
    const deliverableId = Number(ver.deliverable_id);
    const projectId = Number(ver.project_id);
    const commentText = (input.commentText || '').trim();
    const statementText =
      input.statementText?.trim() ||
      (input.decision === 'approved'
        ? `Aprovacao registrada para a versao v${ver.version_number} de "${ver.title}" sem alteracao automatica de contrato.`
        : '');

    const revRows = await this.sql.query(
      `INSERT INTO client_portal.deliverable_reviews (
         version_id, deliverable_id, company_id, project_id, user_id, user_email,
         decision, comment_text, statement_text, idempotency_key
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
      [
        input.versionId,
        deliverableId,
        companyId,
        projectId,
        userId,
        userEmail,
        input.decision,
        commentText,
        statementText,
        input.idempotencyKey || null,
      ]
    );
    const reviewId = Number(revRows[0].id);

    let scopeChangeRequestId: number | undefined;
    if (input.requestScopeChange) {
      const reqRows = await this.sql.query(
        `INSERT INTO client_portal.requests (
           company_id, project_id, created_by_user_id, created_by_email,
           category, title, description, external_status, internal_priority
         ) VALUES ($1, $2, $3, $4, 'scope_change', $5, $6, 'received', 'medium')
         RETURNING id`,
        [
          companyId,
          projectId,
          userId,
          userEmail,
          `Pedido de mudanca: ${String(ver.title)} (v${ver.version_number})`,
          commentText || 'Solicitacao de ajuste de escopo vinculada ao entregavel.',
        ]
      );
      scopeChangeRequestId = Number(reqRows[0].id);
    }

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      actorEmail: userEmail,
      entityType: 'deliverable_review',
      entityId: reviewId,
      action: input.decision,
      summary: { versionId: input.versionId, scopeChangeRequestId: scopeChangeRequestId ?? null },
    });

    return { reviewId, scopeChangeRequestId };
  }

  // --- Console Operations ---

  public async uploadDeliverableVersion(
    input: {
      projectId: number;
      deliverableId?: number;
      title: string;
      description?: string;
      filename: string;
      mimeType: string;
      content: Buffer;
      notes?: string;
      publishImmediately?: boolean;
    },
    actor: { id: number; email: string },
    storage: PortalStorageProvider
  ): Promise<{ deliverableId: number; versionId: number; versionNumber: number; publishStatus: string }> {
    const projRows = await this.sql.query(
      `SELECT company_id FROM internal_os.projects WHERE id = $1 LIMIT 1`,
      [input.projectId]
    );
    if (!projRows[0]) throw new Error('Project not found.');
    const companyId = Number(projRows[0].company_id);

    const validated = validateDeliverableFile({
      companyId,
      projectId: input.projectId,
      filename: input.filename,
      mimeType: input.mimeType,
      content: input.content,
    });

    await storage.putObject(validated.storageKey, input.content, validated.mimeType);

    let deliverableId = input.deliverableId;
    if (!deliverableId) {
      const dRows = await this.sql.query(
        `INSERT INTO client_portal.deliverables (company_id, project_id, title, description, created_by_email)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [companyId, input.projectId, input.title.trim(), (input.description || '').trim(), actor.email]
      );
      deliverableId = Number(dRows[0].id);
    }

    const verMaxRows = await this.sql.query(
      `SELECT COALESCE(MAX(version_number), 0)::int AS max_ver
       FROM client_portal.deliverable_versions
       WHERE deliverable_id = $1`,
      [deliverableId]
    );
    const nextVer = Number(verMaxRows[0]?.max_ver || 0) + 1;
    const publishStatus = input.publishImmediately ? 'published' : 'draft';

    const vRows = await this.sql.query(
      `INSERT INTO client_portal.deliverable_versions (
         deliverable_id, company_id, project_id, version_number,
         original_filename, storage_key, mime_type, size_bytes, checksum_sha256,
         notes, publish_status, uploaded_by_email, published_by_email, published_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        deliverableId,
        companyId,
        input.projectId,
        nextVer,
        validated.safeOriginalName,
        validated.storageKey,
        validated.mimeType,
        validated.sizeBytes,
        validated.checksumSha256,
        (input.notes || '').trim(),
        publishStatus,
        actor.email,
        input.publishImmediately ? actor.email : null,
        input.publishImmediately ? new Date().toISOString() : null,
      ]
    );

    const versionId = Number(vRows[0].id);
    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'deliverable_version',
      entityId: versionId,
      action: input.publishImmediately ? 'upload_and_publish' : 'upload_draft',
      summary: { deliverableId, versionNumber: nextVer },
    });

    return { deliverableId, versionId, versionNumber: nextVer, publishStatus };
  }

  public async transitionVersionStatus(
    versionId: number,
    targetStatus: 'approved_for_client' | 'published' | 'withdrawn',
    actor: { id: number; email: string }
  ): Promise<void> {
    const rows = await this.sql.query(
      `UPDATE client_portal.deliverable_versions
       SET publish_status = $2,
           published_by_email = CASE WHEN $2 = 'published' THEN $3 ELSE published_by_email END,
           published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, NOW()) ELSE published_at END,
           withdrawn_at = CASE WHEN $2 = 'withdrawn' THEN NOW() ELSE withdrawn_at END
       WHERE id = $1
       RETURNING company_id`,
      [versionId, targetStatus, actor.email]
    );
    if (!rows[0]) throw new Error('Deliverable version not found.');

    await PortalAuditService.record(this.sql, {
      companyId: Number(rows[0].company_id),
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'deliverable_version',
      entityId: versionId,
      action: `status_${targetStatus}`,
    });
  }
}
