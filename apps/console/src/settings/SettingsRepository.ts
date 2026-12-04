import type { InternalSqlRunner } from '../internal-os/InternalOsDb.ts';
import type { InternalRole } from '../security/AuthorizationGuard.ts';
import { AuditLogService } from '../audit/AuditLogService.ts';

export interface CompanySettings {
  companyName: string;
  legalName: string;
  taxId: string;
  defaultCurrency: string;
  timezone: string;
  updatedAt: string;
}

export interface UserRoleAssignment {
  adminUserId: number;
  email: string;
  username: string;
  isActive: boolean;
  role: InternalRole;
}

export class SettingsRepository {
  private readonly sql: InternalSqlRunner;
  constructor(sql: InternalSqlRunner) {
    this.sql = sql;
  }

  public async getCompanySettings(): Promise<CompanySettings> {
    const rows = await this.sql.query(
      `SELECT company_name, legal_name, tax_id, default_currency, timezone, updated_at
       FROM internal_os.company_settings WHERE id = 1`
    );
    const r = rows[0] || {};
    return {
      companyName: String(r.company_name || 'Yesode'),
      legalName: String(r.legal_name || ''),
      taxId: String(r.tax_id || ''),
      defaultCurrency: String(r.default_currency || 'BRL'),
      timezone: String(r.timezone || 'America/Sao_Paulo'),
      updatedAt: r.updated_at ? new Date(String(r.updated_at)).toISOString() : new Date().toISOString(),
    };
  }

  public async updateCompanySettings(
    input: Partial<Omit<CompanySettings, 'updatedAt'>>,
    actor: { id: number; email: string }
  ): Promise<CompanySettings> {
    const current = await this.getCompanySettings();
    const rows = await this.sql.query(
      `UPDATE internal_os.company_settings
       SET company_name = $1,
           legal_name = $2,
           tax_id = $3,
           default_currency = $4,
           timezone = $5,
           updated_at = NOW()
       WHERE id = 1
       RETURNING company_name, legal_name, tax_id, default_currency, timezone, updated_at`,
      [
        input.companyName ?? current.companyName,
        input.legalName ?? current.legalName,
        input.taxId ?? current.taxId,
        input.defaultCurrency ?? current.defaultCurrency,
        input.timezone ?? current.timezone,
      ]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'company_settings',
      entityId: 1,
      action: 'update',
      summary: { fields: Object.keys(input) },
    });
    const r = rows[0];
    return {
      companyName: String(r.company_name),
      legalName: String(r.legal_name),
      taxId: String(r.tax_id),
      defaultCurrency: String(r.default_currency),
      timezone: String(r.timezone),
      updatedAt: new Date(String(r.updated_at)).toISOString(),
    };
  }

  public async listUsersWithRoles(): Promise<UserRoleAssignment[]> {
    const rows = await this.sql.query(
      `SELECT u.id AS admin_user_id, u.email, u.username, u.is_active,
              COALESCE(ur.role_slug, 'viewer') AS role_slug
       FROM public.observatory_admin_users u
       LEFT JOIN internal_os.user_roles ur ON ur.admin_user_id = u.id
       ORDER BY u.id ASC`
    );
    return rows.map((r) => ({
      adminUserId: Number(r.admin_user_id),
      email: String(r.email || r.username),
      username: String(r.username),
      isActive: Boolean(r.is_active),
      role: String(r.role_slug) as InternalRole,
    }));
  }

  public async assignRole(
    targetUserId: number,
    role: InternalRole,
    actor: { id: number; email: string }
  ): Promise<void> {
    await this.sql.query(
      `INSERT INTO internal_os.user_roles (admin_user_id, role_slug, assigned_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (admin_user_id) DO UPDATE SET
         role_slug = EXCLUDED.role_slug,
         assigned_by = EXCLUDED.assigned_by,
         assigned_at = NOW()`,
      [targetUserId, role, actor.id]
    );
    await AuditLogService.record(this.sql, {
      actorUserId: actor.id,
      actorEmail: actor.email,
      entityType: 'user_role',
      entityId: targetUserId,
      action: 'assign_role',
      summary: { role },
    });
  }
}
