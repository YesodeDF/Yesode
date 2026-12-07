import dns from 'node:dns/promises';
import ipaddr from 'ipaddr.js';

export class SsrfBlockedError extends Error {
  public readonly code = 'SSRF_BLOCKED';
  public readonly reason: string;

  constructor(reason: string) {
    super(`Blocked URL (${reason})`);
    this.name = 'SsrfBlockedError';
    this.reason = reason;
  }
}

export interface ValidatedUrlTarget {
  url: URL;
  hostname: string;
  port: number;
  pinnedIp: string;
  ipFamily: 4 | 6;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

const BLOCKED_HOSTNAME_SUFFIXES = ['.local', '.internal', '.localhost', '.arpa', '.home.arpa'];

export type DnsResolverFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsResolver: DnsResolverFn = async (hostname) => {
  return dns.lookup(hostname, { all: true, verbatim: true });
};

/**
 * Validates that a parsed IP address is a globally routable unicast address.
 * Blocks loopback, RFC1918, link-local, CGNAT, multicast, ULA, and IPv4-mapped private IPv6.
 */
export function isPublicGlobalIp(rawIp: string): boolean {
  const cleaned = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0];
  if (!ipaddr.isValid(cleaned)) return false;

  let parsed = ipaddr.parse(cleaned);
  if (parsed.kind() === 'ipv6') {
    const v6 = parsed as ipaddr.IPv6;
    if (v6.isIPv4MappedAddress()) {
      parsed = v6.toIPv4Address();
    }
  }

  return parsed.range() === 'unicast';
}

/**
 * Validates static URL syntax before DNS resolution:
 * - http/https only
 * - no embedded credentials
 * - standard ports (80/443) only
 * - no private/local hostnames or literal non-global IPs
 */
export function assertStaticUrlSafe(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new SsrfBlockedError('invalid URL syntax');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new SsrfBlockedError(`disallowed scheme: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('embedded URL credentials are not allowed');
  }

  if (parsed.port) {
    const portNum = Number.parseInt(parsed.port, 10);
    const expectedDefault = parsed.protocol === 'https:' ? 443 : 80;
    if (portNum !== expectedDefault && portNum !== 80 && portNum !== 443) {
      throw new SsrfBlockedError(`disallowed port: ${parsed.port}`);
    }
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) {
    throw new SsrfBlockedError('empty hostname');
  }
  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_HOSTNAME_SUFFIXES.some((s) => host.endsWith(s))) {
    throw new SsrfBlockedError(`disallowed local/internal hostname: ${host}`);
  }

  const bareHost = host.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(bareHost)) {
    if (!isPublicGlobalIp(bareHost)) {
      throw new SsrfBlockedError(`non-global IP literal: ${bareHost}`);
    }
  }

  return parsed;
}

/**
 * Resolves DNS and returns a validated public IP for DNS-pinned HTTP connections (OWASP SSRF mitigation).
 * Re-run this on every redirect hop.
 */
export async function validateAndPinUrlTarget(
  rawUrl: string,
  resolver: DnsResolverFn = defaultDnsResolver,
): Promise<ValidatedUrlTarget> {
  const url = assertStaticUrlSafe(rawUrl);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const port = url.port
    ? Number.parseInt(url.port, 10)
    : url.protocol === 'https:'
      ? 443
      : 80;

  if (ipaddr.isValid(host)) {
    if (!isPublicGlobalIp(host)) {
      throw new SsrfBlockedError(`non-global IP literal: ${host}`);
    }
    const parsed = ipaddr.parse(host);
    return {
      url,
      hostname: url.hostname,
      port,
      pinnedIp: parsed.toNormalizedString(),
      ipFamily: parsed.kind() === 'ipv4' ? 4 : 6,
    };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await resolver(host);
  } catch (err) {
    throw new SsrfBlockedError(`DNS resolution failed for ${host}: ${(err as Error).message}`);
  }

  if (!records || records.length === 0) {
    throw new SsrfBlockedError(`no DNS records for ${host}`);
  }

  for (const record of records) {
    if (!isPublicGlobalIp(record.address)) {
      throw new SsrfBlockedError(`DNS resolved to non-global IP ${record.address} for ${host}`);
    }
  }

  const chosen = records[0];
  return {
    url,
    hostname: url.hostname,
    port,
    pinnedIp: chosen.address,
    ipFamily: chosen.family === 6 ? 6 : 4,
  };
}
