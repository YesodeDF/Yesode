const cryptoApi = globalThis.crypto;

export const BASE64_MAX_CHARS = 500_000;
export const QR_MAX_CHARS = 2_048;
export const UUID_MAX_BATCH = 100;
export const REGEX_MAX_PATTERN_CHARS = 500;
export const REGEX_MAX_INPUT_CHARS = 50_000;
export const REGEX_MAX_MATCHES = 500;

export class Base64Codec {
  public static encode(input: string, urlSafe = false): string {
    if (input.length > BASE64_MAX_CHARS) {
      throw new Error(`Input exceeds ${BASE64_MAX_CHARS} characters.`);
    }
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const std = btoa(binary);
    if (!urlSafe) return std;
    return std.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  public static decode(input: string): string {
    const trimmed = input.trim();
    if (trimmed.length > BASE64_MAX_CHARS) {
      throw new Error(`Input exceeds ${BASE64_MAX_CHARS} characters.`);
    }
    if (!trimmed) return '';
    const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(padded)) {
      throw new Error('Invalid Base64 input.');
    }
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
}

export type UuidFormat = 'uuid-v4' | 'hex-32' | 'token-base64url';

export class UuidGenerator {
  public static generateBatch(count: number, format: UuidFormat = 'uuid-v4'): string[] {
    if (!Number.isInteger(count) || count < 1 || count > UUID_MAX_BATCH) {
      throw new Error(`Count must be an integer between 1 and ${UUID_MAX_BATCH}.`);
    }
    const out: string[] = [];
    for (let i = 0; i < count; i += 1) {
      if (format === 'uuid-v4') {
        out.push(cryptoApi.randomUUID());
      } else if (format === 'hex-32') {
        const bytes = new Uint8Array(16);
        cryptoApi.getRandomValues(bytes);
        out.push(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''));
      } else {
        const bytes = new Uint8Array(24);
        cryptoApi.getRandomValues(bytes);
        let bin = '';
        for (const b of bytes) bin += String.fromCharCode(b);
        out.push(btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''));
      }
    }
    return out;
  }
}

export function validateQrPayload(text: string, size: number, ecLevel: string): {
  text: string;
  size: number;
  ecLevel: 'L' | 'M' | 'Q' | 'H';
} {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('QR payload cannot be empty.');
  if (trimmed.length > QR_MAX_CHARS) {
    throw new Error(`QR payload exceeds ${QR_MAX_CHARS} characters.`);
  }
  const safeSize = Number.isInteger(size) && size >= 128 && size <= 512 ? size : 256;
  const safeEc = (['L', 'M', 'Q', 'H'].includes(ecLevel) ? ecLevel : 'M') as 'L' | 'M' | 'Q' | 'H';
  return { text: trimmed, size: safeSize, ecLevel: safeEc };
}

export interface RegexMatchItem {
  index: number;
  match: string;
  groups: string[];
}

const NESTED_QUANTIFIER_RE = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;

export class RegexEvaluator {
  public static evaluate(pattern: string, flagsRaw: string, input: string): {
    matches: RegexMatchItem[];
    truncated: boolean;
  } {
    if (!pattern) throw new Error('Pattern cannot be empty.');
    if (pattern.length > REGEX_MAX_PATTERN_CHARS) {
      throw new Error(`Pattern exceeds ${REGEX_MAX_PATTERN_CHARS} characters.`);
    }
    if (input.length > REGEX_MAX_INPUT_CHARS) {
      throw new Error(`Test input exceeds ${REGEX_MAX_INPUT_CHARS} characters.`);
    }
    if (NESTED_QUANTIFIER_RE.test(pattern)) {
      throw new Error('Nested quantifiers are blocked to prevent catastrophic backtracking (ReDoS).');
    }

    const allowedFlags = new Set(['g', 'i', 'm', 's', 'u']);
    const flags = Array.from(new Set(flagsRaw.split('').filter((f) => allowedFlags.has(f)))).join('');
    const regex = new RegExp(pattern, flags);

    const matches: RegexMatchItem[] = [];
    if (!flags.includes('g')) {
      const m = regex.exec(input);
      if (m) {
        matches.push({ index: m.index, match: m[0], groups: m.slice(1).map((g) => g ?? '') });
      }
      return { matches, truncated: false };
    }

    let truncated = false;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(input)) !== null) {
      matches.push({ index: m.index, match: m[0], groups: m.slice(1).map((g) => g ?? '') });
      if (matches.length >= REGEX_MAX_MATCHES) {
        truncated = true;
        break;
      }
      if (m[0].length === 0) {
        regex.lastIndex += 1;
      }
    }
    return { matches, truncated };
  }
}
