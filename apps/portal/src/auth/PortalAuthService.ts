import crypto from 'node:crypto';
import type { PortalSqlRunner } from '../db/PortalDb.ts';
import { PortalAuditService } from '../db/PortalDb.ts';
import {
  generateOpaqueToken,
  hashToken,
  PORTAL_REFRESH_TTL_SECONDS,
  signPortalAccessJwt,
  type PortalCompanyOption,
  type PortalRole,
} from '../security/PortalAuthGuard.ts';

const ACTIVATION_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateActivationCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += ACTIVATION_ALPHABET[bytes[i] % ACTIVATION_ALPHABET.length];
  }
  return `YSD-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export function hashPortalPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPortalPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function verifyConsoleAdminPassword(plainPassword: string, storedHash: string): boolean {
  if (!plainPassword || !storedHash) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !/^[a-f0-9]{64,}$/i.test(hashHex)) return false;
  try {
    const expectedBuf = Buffer.from(hashHex, 'hex');
    const actualBuf = crypto.scryptSync(plainPassword, saltHex, expectedBuf.length, {
      N: 16384,
      r: 8,
      p: 1,
    });
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export interface PortalAuthTokens {
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    userId?: number;
    email: string;
    fullName: string;
    companyId: number;
    companyName: string;
    role: PortalRole;
    isAdminPreview?: boolean;
    availableCompanies?: PortalCompanyOption[];
  };
}

export class PortalAuthService {
  constructor(private readonly sql: PortalSqlRunner) {}

  public async createInvitation(
    input: {
      companyId: number;
      email: string;
      fullName?: string;
      role: PortalRole;
      projectIds?: number[];
      expiresHours?: number;
    },
    actor: { id: number; email: string }
  ): Promise<{ invitationId: number; rawToken: string; activationCode: string; expiresAt: string }> {
    const email = input.email.trim().toLowerCase();
    if (!email.includes('@')) throw new Error('Valid email is required.');

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const activationCode = generateActivationCode();
    const activationCodeHash = hashToken(activationCode);
    const expiresAt = new Date(Date.now() + (input.expiresHours ?? 72) * 3600_000).toISOString();

    const rows = await this.sql.query(
      `INSERT INTO client_portal.invitations (
         company_id, email, full_name, role, project_ids, token_hash, activation_code_hash, status,
         invited_by_user_id, invited_by_email, expires_at
       ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'pending', $8, $9, $10::timestamptz)
       RETURNING id, expires_at`,
      [
        input.companyId,
        email,
        (input.fullName || '').trim(),
        input.role,
        JSON.stringify(input.projectIds ?? []),
        tokenHash,
        activationCodeHash,
        actor.id,
        actor.email,
        expiresAt,
      ]
    );

    const invitationId = Number(rows[0].id);
    await PortalAuditService.record(this.sql, {
      companyId: input.companyId,
      actorType: 'console_user',
      actorId: actor.id,
      actorEmail: actor.email,
      entityType: 'invitation',
      entityId: invitationId,
      action: 'create',
      summary: { email, role: input.role },
    });

    return { invitationId, rawToken, activationCode, expiresAt };
  }

  public async activateWithCode(input: {
    email: string;
    activationCode: string;
    password: string;
    fullName?: string;
  }): Promise<PortalAuthTokens> {
    const email = input.email.trim().toLowerCase();
    const normalizedCode = input.activationCode.trim().toUpperCase();
    if (!email.includes('@')) throw new Error('Valid email is required.');
    if (!normalizedCode) throw new Error('Activation code is required.');
    if (input.password.length < 10) {
      throw new Error('Application password must have at least 10 characters.');
    }

    const codeHash = hashToken(normalizedCode);
    const invRows = await this.sql.query(
      `UPDATE client_portal.invitations
       SET status = 'accepted', used_at = NOW()
       WHERE email = $1
         AND (activation_code_hash = $2 OR token_hash = $2)
         AND status = 'pending'
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING id, company_id, email, full_name, role`,
      [email, codeHash]
    );
    const inv = invRows[0];
    if (!inv) {
      throw new Error('Activation code is invalid, expired, revoked, or already used.');
    }

    const companyId = Number(inv.company_id);
    const role = String(inv.role) as PortalRole;
    const displayName = (input.fullName || String(inv.full_name || '')).trim();
    const passwordHash = hashPortalPassword(input.password);

    const userRows = await this.sql.query(
      `INSERT INTO client_portal.users (email, full_name, password_hash, activated_at, is_active, last_login_at)
       VALUES ($1, $2, $3, NOW(), TRUE, NOW())
       ON CONFLICT (email) DO UPDATE
         SET full_name = CASE WHEN EXCLUDED.full_name != '' THEN EXCLUDED.full_name ELSE client_portal.users.full_name END,
             password_hash = EXCLUDED.password_hash,
             activated_at = NOW(),
             is_active = TRUE,
             last_login_at = NOW(),
             session_version = client_portal.users.session_version + 1,
             updated_at = NOW()
       RETURNING id`,
      [email, displayName, passwordHash]
    );
    const userId = Number(userRows[0].id);

    await this.sql.query(
      `INSERT INTO client_portal.memberships (user_id, company_id, role, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (user_id, company_id) DO UPDATE
         SET role = EXCLUDED.role,
             status = 'active',
             updated_at = NOW()`,
      [userId, companyId, role]
    );

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      actorEmail: email,
      entityType: 'invitation',
      entityId: Number(inv.id),
      action: 'activate_with_code',
      summary: { role },
    });

    return this.issueTokensForUser(userId, companyId);
  }

  public async loginWithPassword(rawEmail: string, password: string): Promise<PortalAuthTokens> {
    const email = rawEmail.trim().toLowerCase();
    const rows = await this.sql.query(
      `SELECT u.id, u.password_hash, u.is_active, m.company_id, m.status AS membership_status
       FROM client_portal.users u
       INNER JOIN client_portal.memberships m ON m.user_id = u.id
       WHERE u.email = $1
       ORDER BY m.id ASC
       LIMIT 1`,
      [email]
    );
    const row = rows[0];
    if (!row || !row.password_hash) {
      // Constant-time mitigation against user enumeration
      crypto.scryptSync(password || 'dummy', 'yesode-portal-timing-salt', 64);
      throw new Error('Invalid credentials or account not activated.');
    }

    const valid = verifyPortalPassword(password, String(row.password_hash));
    if (!valid || !row.is_active || String(row.membership_status) !== 'active') {
      throw new Error('Invalid credentials or suspended access.');
    }

    const userId = Number(row.id);
    const companyId = Number(row.company_id);
    await this.sql.query(
      `UPDATE client_portal.users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [userId]
    );

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      actorEmail: email,
      entityType: 'session',
      entityId: userId,
      action: 'login_password',
    });

    return this.issueTokensForUser(userId, companyId);
  }

  public async revokeInvitation(
    invitationId: number,
    actor: { id: number; email: string }
  ): Promise<void> {
    const rows = await this.sql.query(
      `UPDATE client_portal.invitations
       SET status = 'revoked', revoked_at = NOW()
       WHERE id = $1 AND status = 'pending'
       RETURNING company_id, email`,
      [invitationId]
    );
    if (rows[0]) {
      await PortalAuditService.record(this.sql, {
        companyId: Number(rows[0].company_id),
        actorType: 'console_user',
        actorId: actor.id,
        actorEmail: actor.email,
        entityType: 'invitation',
        entityId: invitationId,
        action: 'revoke',
        summary: { email: String(rows[0].email) },
      });
    }
  }

  public async acceptInvitation(
    rawToken: string,
    fullNameOverride?: string
  ): Promise<PortalAuthTokens> {
    const tokenHash = hashToken(rawToken.trim());
    const invRows = await this.sql.query(
      `UPDATE client_portal.invitations
       SET status = 'accepted', used_at = NOW()
       WHERE token_hash = $1
         AND status = 'pending'
         AND used_at IS NULL
         AND expires_at > NOW()
       RETURNING id, company_id, email, full_name, role`,
      [tokenHash]
    );
    const inv = invRows[0];
    if (!inv) {
      throw new Error('Invitation is invalid, expired, revoked, or already used.');
    }

    const email = String(inv.email).toLowerCase();
    const companyId = Number(inv.company_id);
    const role = String(inv.role) as PortalRole;
    const displayName = (fullNameOverride || String(inv.full_name || '')).trim();

    const userRows = await this.sql.query(
      `INSERT INTO client_portal.users (email, full_name, is_active, last_login_at)
       VALUES ($1, $2, TRUE, NOW())
       ON CONFLICT (email) DO UPDATE
         SET full_name = CASE WHEN EXCLUDED.full_name != '' THEN EXCLUDED.full_name ELSE client_portal.users.full_name END,
             is_active = TRUE,
             last_login_at = NOW(),
             updated_at = NOW()
       RETURNING id, email, full_name, session_version`,
      [email, displayName]
    );
    const user = userRows[0];
    const userId = Number(user.id);

    await this.sql.query(
      `INSERT INTO client_portal.memberships (user_id, company_id, role, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (user_id, company_id) DO UPDATE
         SET role = EXCLUDED.role,
             status = 'active',
             updated_at = NOW()`,
      [userId, companyId, role]
    );

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      actorEmail: email,
      entityType: 'invitation',
      entityId: Number(inv.id),
      action: 'accept',
      summary: { role },
    });

    return this.issueTokensForUser(userId, companyId);
  }

  public async requestMagicLink(rawEmail: string): Promise<{
    sent: boolean;
    rawToken?: string;
    companyId?: number;
    email?: string;
  }> {
    const email = rawEmail.trim().toLowerCase();
    const rows = await this.sql.query(
      `SELECT u.id AS user_id, m.company_id
       FROM client_portal.users u
       INNER JOIN client_portal.memberships m ON m.user_id = u.id
       WHERE u.email = $1 AND u.is_active = TRUE AND m.status = 'active'
       ORDER BY m.id ASC
       LIMIT 1`,
      [email]
    );
    if (!rows[0]) {
      return { sent: false };
    }

    const userId = Number(rows[0].user_id);
    const companyId = Number(rows[0].company_id);
    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();

    await this.sql.query(
      `INSERT INTO client_portal.magic_links (user_id, company_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [userId, companyId, tokenHash, expiresAt]
    );

    return { sent: true, rawToken, companyId, email };
  }

  public async verifyMagicLink(rawToken: string): Promise<PortalAuthTokens> {
    const tokenHash = hashToken(rawToken.trim());
    const rows = await this.sql.query(
      `UPDATE client_portal.magic_links
       SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING user_id, company_id`,
      [tokenHash]
    );
    if (!rows[0]) {
      throw new Error('Magic link is invalid or expired.');
    }

    const userId = Number(rows[0].user_id);
    const companyId = Number(rows[0].company_id);

    await this.sql.query(
      `UPDATE client_portal.users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [userId]
    );

    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      entityType: 'session',
      entityId: userId,
      action: 'login_magic_link',
    });

    return this.issueTokensForUser(userId, companyId);
  }

  public async rotateRefreshToken(rawRefreshToken: string): Promise<PortalAuthTokens> {
    const tokenHash = hashToken(rawRefreshToken.trim());
    const rows = await this.sql.query(
      `SELECT id, user_id, company_id, family_id, expires_at, revoked_at, replaced_by_hash
       FROM client_portal.refresh_tokens
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );
    const row = rows[0];
    if (!row) {
      throw new Error('Refresh token invalid.');
    }
    if (row.revoked_at || row.replaced_by_hash) {
      await this.sql.query(
        `UPDATE client_portal.refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL`,
        [String(row.family_id)]
      );
      throw new Error('Refresh token reuse detected. Session family revoked.');
    }
    if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
      throw new Error('Refresh token expired.');
    }

    const userId = Number(row.user_id);
    const companyId = Number(row.company_id);
    const tokens = await this.issueTokensForUser(userId, companyId, String(row.family_id));
    await this.sql.query(
      `UPDATE client_portal.refresh_tokens
       SET revoked_at = NOW(), replaced_by_hash = $2
       WHERE id = $1`,
      [Number(row.id), hashToken(tokens.refreshToken)]
    );
    return tokens;
  }

  public async logout(
    userId: number,
    companyId: number,
    rawRefreshToken?: string,
    isAdminPreview = false
  ): Promise<void> {
    if (isAdminPreview) {
      await PortalAuditService.record(this.sql, {
        companyId,
        actorType: 'console_user',
        actorId: userId,
        entityType: 'admin_preview_session',
        entityId: userId,
        action: 'logout',
      });
      return;
    }
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      const fam = await this.sql.query(
        `SELECT family_id FROM client_portal.refresh_tokens WHERE token_hash = $1 LIMIT 1`,
        [tokenHash]
      );
      if (fam[0]) {
        await this.sql.query(
          `UPDATE client_portal.refresh_tokens SET revoked_at = NOW() WHERE family_id = $1 AND revoked_at IS NULL`,
          [String(fam[0].family_id)]
        );
      }
    }
    await this.sql.query(
      `UPDATE client_portal.users SET session_version = session_version + 1, updated_at = NOW() WHERE id = $1`,
      [userId]
    );
    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      entityType: 'session',
      entityId: userId,
      action: 'logout',
    });
  }

  public async setMembershipStatus(
    membershipId: number,
    status: 'active' | 'suspended' | 'revoked',
    actor: { id: number; email: string }
  ): Promise<void> {
    const rows = await this.sql.query(
      `UPDATE client_portal.memberships
       SET status = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING user_id, company_id`,
      [membershipId, status]
    );
    if (rows[0]) {
      const userId = Number(rows[0].user_id);
      const companyId = Number(rows[0].company_id);
      if (status !== 'active') {
        await this.sql.query(
          `UPDATE client_portal.users SET session_version = session_version + 1, updated_at = NOW() WHERE id = $1`,
          [userId]
        );
        await this.sql.query(
          `UPDATE client_portal.refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND company_id = $2 AND revoked_at IS NULL`,
          [userId, companyId]
        );
      }
      await PortalAuditService.record(this.sql, {
        companyId,
        actorType: 'console_user',
        actorId: actor.id,
        actorEmail: actor.email,
        entityType: 'membership',
        entityId: membershipId,
        action: `status_${status}`,
      });
    }
  }

  public async listCompanyAccessForConsole(companyId: number): Promise<{
    members: Array<{
      id: number;
      userId: number;
      email: string;
      fullName: string;
      role: PortalRole;
      status: string;
      lastLoginAt: string | null;
    }>;
    invitations: Array<{
      id: number;
      email: string;
      fullName: string;
      role: PortalRole;
      status: string;
      expiresAt: string;
    }>;
  }> {
    const [mRows, iRows] = await Promise.all([
      this.sql.query(
        `SELECT m.id, m.user_id, u.email, u.full_name, m.role, m.status, u.last_login_at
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
         ORDER BY id DESC
         LIMIT 50`,
        [companyId]
      ),
    ]);

    return {
      members: mRows.map((r) => ({
        id: Number(r.id),
        userId: Number(r.user_id),
        email: String(r.email),
        fullName: String(r.full_name || ''),
        role: String(r.role) as PortalRole,
        status: String(r.status),
        lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
      })),
      invitations: iRows.map((r) => ({
        id: Number(r.id),
        email: String(r.email),
        fullName: String(r.full_name || ''),
        role: String(r.role) as PortalRole,
        status: String(r.status),
        expiresAt: String(r.expires_at),
      })),
    };
  }

  public async updateProfile(
    userId: number,
    companyId: number,
    input: { fullName: string; phone?: string; jobTitle?: string }
  ): Promise<void> {
    await this.sql.query(
      `UPDATE client_portal.users
       SET full_name = $2, phone = $3, job_title = $4, updated_at = NOW()
       WHERE id = $1`,
      [userId, input.fullName.trim(), (input.phone || '').trim(), (input.jobTitle || '').trim()]
    );
    await PortalAuditService.record(this.sql, {
      companyId,
      actorType: 'portal_user',
      actorId: userId,
      entityType: 'user_profile',
      entityId: userId,
      action: 'update',
    });
  }

  public async loginAsAdminPreview(
    identifier: string,
    password: string,
    requestedCompanyId?: number
  ): Promise<PortalAuthTokens> {
    const normalized = identifier.trim().toLowerCase();
    if (!normalized || !password) {
      throw new Error('Informe usuário/e-mail e senha de administrador.');
    }

    const adminRows = await this.sql.query(
      `SELECT id, username, email, password_hash, session_version, is_active
       FROM public.observatory_admin_users
       WHERE is_active = TRUE AND (LOWER(email) = $1 OR LOWER(username) = $1)
       LIMIT 1`,
      [normalized]
    );
    const admin = adminRows[0];
    if (!admin || !admin.password_hash) {
      crypto.scryptSync(password || 'dummy', 'yesode-admin-timing-salt', 64, { N: 16384, r: 8, p: 1 });
      throw new Error('Credenciais administrativas inválidas ou usuário inativo.');
    }

    const valid = verifyConsoleAdminPassword(password, String(admin.password_hash));
    if (!valid) {
      throw new Error('Credenciais administrativas inválidas ou usuário inativo.');
    }

    return this.issueAdminPreviewTokens(
      {
        id: Number(admin.id),
        username: String(admin.username || ''),
        email: String(admin.email || ''),
        sessionVersion: Number(admin.session_version || 1),
      },
      requestedCompanyId,
      'admin_preview_login'
    );
  }

  public async exchangeAdminPreviewToken(rawToken: string): Promise<PortalAuthTokens> {
    const tokenHash = hashToken(rawToken.trim());
    const rows = await this.sql.query(
      `UPDATE client_portal.admin_preview_tokens
       SET used_at = NOW()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
       RETURNING company_id, admin_email`,
      [tokenHash]
    );
    const row = rows[0];
    if (!row) {
      throw new Error('Token de preview administrativo inválido, expirado ou já utilizado.');
    }

    const adminEmail = String(row.admin_email || '').trim().toLowerCase();
    const adminRows = await this.sql.query(
      `SELECT id, username, email, session_version, is_active
       FROM public.observatory_admin_users
       WHERE is_active = TRUE AND LOWER(email) = $1
       LIMIT 1`,
      [adminEmail]
    );
    const admin = adminRows[0];
    if (!admin) {
      throw new Error('Administrador não encontrado ou inativo.');
    }

    return this.issueAdminPreviewTokens(
      {
        id: Number(admin.id),
        username: String(admin.username || ''),
        email: String(admin.email || ''),
        sessionVersion: Number(admin.session_version || 1),
      },
      Number(row.company_id),
      'admin_preview_exchange'
    );
  }

  public async switchAdminPreviewCompany(
    adminUser: { id: number; email: string; sessionVersion: number },
    targetCompanyId: number
  ): Promise<PortalAuthTokens> {
    const adminRows = await this.sql.query(
      `SELECT id, username, email, session_version, is_active
       FROM public.observatory_admin_users
       WHERE id = $1 AND is_active = TRUE
       LIMIT 1`,
      [adminUser.id]
    );
    const admin = adminRows[0];
    if (!admin || Number(admin.session_version || 1) !== adminUser.sessionVersion) {
      throw new Error('Sessão administrativa inválida ou expirada.');
    }

    return this.issueAdminPreviewTokens(
      {
        id: Number(admin.id),
        username: String(admin.username || ''),
        email: String(admin.email || ''),
        sessionVersion: Number(admin.session_version || 1),
      },
      targetCompanyId,
      'admin_preview_switch_company'
    );
  }

  private async issueAdminPreviewTokens(
    admin: { id: number; username: string; email: string; sessionVersion: number },
    requestedCompanyId: number | undefined,
    auditAction: string
  ): Promise<PortalAuthTokens> {
    const companiesRows = await this.sql.query(
      `SELECT id, COALESCE(NULLIF(name, ''), legal_name, 'Empresa #' || id::text) AS display_name
       FROM internal_os.companies
       ORDER BY id ASC`
    );
    if (companiesRows.length === 0) {
      throw new Error('Nenhum cliente/empresa cadastrado no sistema para visualizar.');
    }

    const availableCompanies: PortalCompanyOption[] = companiesRows.map((c) => ({
      id: Number(c.id),
      name: String(c.display_name),
    }));

    const selected =
      (requestedCompanyId
        ? availableCompanies.find((c) => c.id === requestedCompanyId)
        : undefined) || availableCompanies[0];

    const accessToken = signPortalAccessJwt({
      sub: admin.id,
      cid: selected.id,
      role: 'client_owner',
      sv: admin.sessionVersion,
      adm: true,
      admEmail: admin.email,
    });

    await PortalAuditService.record(this.sql, {
      companyId: selected.id,
      actorType: 'console_user',
      actorId: admin.id,
      actorEmail: admin.email,
      entityType: 'admin_preview_session',
      entityId: selected.id,
      action: auditAction,
      summary: { companyName: selected.name },
    });

    return {
      accessToken,
      refreshToken: '',
      user: {
        id: admin.id,
        userId: admin.id,
        email: admin.email,
        fullName: `Admin (${admin.username || admin.email})`,
        companyId: selected.id,
        companyName: selected.name,
        role: 'client_owner',
        isAdminPreview: true,
        availableCompanies,
      },
    };
  }

  private async issueTokensForUser(
    userId: number,
    companyId: number,
    existingFamilyId?: string
  ): Promise<PortalAuthTokens> {
    const rows = await this.sql.query(
      `SELECT u.id, u.email, u.full_name, u.session_version, u.is_active,
              m.role, m.status AS membership_status, c.name AS company_name, c.legal_name
       FROM client_portal.users u
       INNER JOIN client_portal.memberships m ON m.user_id = u.id
       INNER JOIN internal_os.companies c ON c.id = m.company_id
       WHERE u.id = $1 AND m.company_id = $2
       LIMIT 1`,
      [userId, companyId]
    );
    const row = rows[0];
    if (!row || !row.is_active || String(row.membership_status) !== 'active') {
      throw new Error('Membership is suspended or inactive.');
    }

    const role = String(row.role) as PortalRole;
    const sv = Number(row.session_version);
    const accessToken = signPortalAccessJwt({ sub: userId, cid: companyId, role, sv });
    const refreshToken = generateOpaqueToken(40);
    const familyId = existingFamilyId || crypto.randomUUID();
    const refreshExpiresAt = new Date(Date.now() + PORTAL_REFRESH_TTL_SECONDS * 1000).toISOString();

    await this.sql.query(
      `INSERT INTO client_portal.refresh_tokens (user_id, company_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz)`,
      [userId, companyId, familyId, hashToken(refreshToken), refreshExpiresAt]
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: userId,
        email: String(row.email),
        fullName: String(row.full_name || ''),
        companyId,
        companyName: String(row.company_name || row.legal_name || ''),
        role,
      },
    };
  }
}
