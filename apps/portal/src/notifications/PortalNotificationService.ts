import { Resend } from 'resend';
import type { PortalSqlRunner } from '../db/PortalDb.ts';

export class PortalNotificationService {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async enqueueAndSend(input: {
    companyId: number;
    recipientEmail: string;
    eventType: string;
    subject: string;
    targetPath: string;
    dedupKey: string;
    authTokenUrl?: string;
  }): Promise<{ status: 'sent' | 'failed' | 'skipped' }> {
    const existing = await this.sql.query(
      `SELECT id, status FROM client_portal.notification_outbox WHERE dedup_key = $1 LIMIT 1`,
      [input.dedupKey]
    );
    if (existing[0] && String(existing[0].status) === 'sent') {
      return { status: 'skipped' };
    }

    let outboxId: number;
    if (existing[0]) {
      outboxId = Number(existing[0].id);
    } else {
      const ins = await this.sql.query(
        `INSERT INTO client_portal.notification_outbox (
           company_id, recipient_email, event_type, subject, target_path, dedup_key, status
         ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
         RETURNING id`,
        [
          input.companyId,
          input.recipientEmail.trim().toLowerCase(),
          input.eventType,
          input.subject,
          input.targetPath,
          input.dedupKey,
        ]
      );
      outboxId = Number(ins[0].id);
    }

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail = process.env.PORTAL_FROM_EMAIL?.trim() || 'Yesode Portal <portal@yesode.com>';
    const portalOrigin = process.env.PORTAL_PUBLIC_URL?.trim() || 'https://portal.yesode.com';
    const actionUrl = input.authTokenUrl || `${portalOrigin}${input.targetPath}`;

    if (!apiKey) {
      await this.sql.query(
        `UPDATE client_portal.notification_outbox
         SET status = 'skipped', attempts = attempts + 1, last_error = 'RESEND_API_KEY not configured'
         WHERE id = $1`,
        [outboxId]
      );
      return { status: 'skipped' };
    }

    try {
      const resend = new Resend(apiKey);
      // Never include private documents, credentials, or sensitive financial figures in the email body.
      await resend.emails.send({
        from: fromEmail,
        to: input.recipientEmail.trim().toLowerCase(),
        subject: input.subject,
        html: `
          <div style="font-family: 'Times New Roman', Times, serif; color: #0f172a; max-width: 560px; margin: 0 auto; padding: 24px;">
            <h2 style="margin: 0 0 12px;">Yesode — Portal do Cliente</h2>
            <p style="margin: 0 0 16px; line-height: 1.5;">${escapeHtml(input.subject)}</p>
            <p style="margin: 0 0 20px; color: #475569; font-size: 14px;">
              Acesse o ambiente autenticado para visualizar os detalhes com segurança.
            </p>
            <a href="${escapeHtml(actionUrl)}"
               style="display: inline-block; background: #0f172a; color: #f8fafc; padding: 10px 18px; border-radius: 6px; text-decoration: none; font-weight: 600;">
              Acessar Portal do Cliente
            </a>
          </div>
        `,
      });
      await this.sql.query(
        `UPDATE client_portal.notification_outbox
         SET status = 'sent', attempts = attempts + 1, sent_at = NOW(), last_error = NULL
         WHERE id = $1`,
        [outboxId]
      );
      return { status: 'sent' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Send failed';
      await this.sql.query(
        `UPDATE client_portal.notification_outbox
         SET status = 'failed', attempts = attempts + 1, last_error = $2
         WHERE id = $1`,
        [outboxId, msg.slice(0, 400)]
      );
      return { status: 'failed' };
    }
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
