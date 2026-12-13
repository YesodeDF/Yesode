import type { InternalSqlRunner } from '../internal-os/InternalOsDb.ts';

export type InternalRole = 'owner' | 'admin' | 'member' | 'viewer';

const ROLE_WEIGHT: Record<InternalRole, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export class ForbiddenRoleError extends Error {
  public readonly statusCode = 403;
  constructor(message = 'Insufficient role permissions for this operation.') {
    super(message);
    this.name = 'ForbiddenRoleError';
  }
}

export class AuthorizationGuard {
  public static async resolveUserRole(
    sql: InternalSqlRunner,
    adminUserId: number
  ): Promise<InternalRole> {
    const rows = await sql.query(
      `SELECT role_slug FROM internal_os.user_roles WHERE admin_user_id = $1 LIMIT 1`,
      [adminUserId]
    );
    const slug = rows[0]?.role_slug ? String(rows[0].role_slug) : '';
    if (slug && Object.prototype.hasOwnProperty.call(ROLE_WEIGHT, slug)) {
      return slug as InternalRole;
    }

    return 'viewer';
  }

  /**
   * Explicitly bootstraps the very first 'owner' in an empty user_roles table.
   * Serialized with an advisory transaction lock (or table lock fallback) so concurrent
   * invocations cannot promote multiple admins.
   */
  public static async bootstrapOwner(
    sql: InternalSqlRunner,
    adminUserId: number
  ): Promise<{ granted: boolean; reason: 'bootstrapped' | 'owner_exists' | 'invalid_admin' }> {
    if (!Number.isSafeInteger(adminUserId) || adminUserId <= 0) {
      return { granted: false, reason: 'invalid_admin' };
    }

    const inserted = await sql.query(
      `WITH locked AS (
         SELECT pg_advisory_xact_lock(904201)
       )
       INSERT INTO internal_os.user_roles (admin_user_id, role_slug, assigned_by)
       SELECT $1, 'owner', $1
       FROM locked
       WHERE EXISTS (
         SELECT 1 FROM public.observatory_admin_users WHERE id = $1 AND is_active = TRUE
       )
       AND NOT EXISTS (
         SELECT 1 FROM internal_os.user_roles WHERE role_slug = 'owner'
       )
       ON CONFLICT (admin_user_id) DO UPDATE SET
         role_slug = 'owner',
         assigned_by = $1,
         assigned_at = NOW()
       RETURNING admin_user_id`,
      [adminUserId]
    );

    if (inserted.length > 0) {
      return { granted: true, reason: 'bootstrapped' };
    }

    const existingOwners = await sql.query(
      `SELECT admin_user_id FROM internal_os.user_roles WHERE role_slug = 'owner' LIMIT 1`
    );
    if (existingOwners.length > 0) {
      return { granted: false, reason: 'owner_exists' };
    }

    return { granted: false, reason: 'invalid_admin' };
  }

  public static hasMinimumRole(actual: InternalRole, required: InternalRole): boolean {
    return ROLE_WEIGHT[actual] >= ROLE_WEIGHT[required];
  }

  public static async requireRole(
    sql: InternalSqlRunner,
    adminUserId: number,
    required: InternalRole
  ): Promise<InternalRole> {
    const actual = await AuthorizationGuard.resolveUserRole(sql, adminUserId);
    if (!AuthorizationGuard.hasMinimumRole(actual, required)) {
      throw new ForbiddenRoleError(
        `Operation requires role '${required}' or higher (current: '${actual}').`
      );
    }
    return actual;
  }
}
