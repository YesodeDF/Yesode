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
    if (rows[0]?.role_slug) {
      return String(rows[0].role_slug) as InternalRole;
    }

    // Bootstrap safety: if no user_roles have been assigned yet, grant 'owner' to existing active admin
    const countRows = await sql.query(`SELECT COUNT(*)::int AS total FROM internal_os.user_roles`);
    const total = Number(countRows[0]?.total || 0);
    if (total === 0) {
      await sql.query(
        `INSERT INTO internal_os.user_roles (admin_user_id, role_slug, assigned_by)
         VALUES ($1, 'owner', $1)
         ON CONFLICT (admin_user_id) DO NOTHING`,
        [adminUserId]
      );
      return 'owner';
    }

    return 'viewer';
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
