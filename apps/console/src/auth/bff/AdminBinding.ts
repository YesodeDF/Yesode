// Server-only pilot bindings. Never infer administrative access from the email claim.
export function resolveAdminBinding(
  issuer: string,
  subject: string,
  config = process.env.CONSOLE_ADMIN_BINDINGS_JSON
): number | null {
  if (!config || !issuer || !subject) return null;
  let bindings: unknown;
  try {
    bindings = JSON.parse(config);
  } catch {
    return null;
  }
  if (!Array.isArray(bindings)) return null;
  const identities = new Set<string>();
  const ids = new Set<number>();
  let result: number | null = null;
  for (const row of bindings) {
    if (!row || typeof row.issuer !== 'string' || !row.issuer ||
        typeof row.subject !== 'string' || !row.subject ||
        !Number.isSafeInteger(row.adminId) || row.adminId <= 0) return null;
    const key = JSON.stringify([row.issuer, row.subject]);
    if (identities.has(key) || ids.has(row.adminId)) return null;
    identities.add(key);
    ids.add(row.adminId);
    if (issuer === row.issuer && subject === row.subject) result = row.adminId;
  }
  return result;
}
