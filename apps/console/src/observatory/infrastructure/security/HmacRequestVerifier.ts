import crypto from 'crypto';
import type { ServiceSlug } from '../../domain/entities/ObservatoryTypes.ts';
import type { IObservatoryStoragePort, ITelemetryBufferPort } from '../../domain/ObservatoryPorts.ts';

export class HmacRequestVerifier {
  private static readonly MAX_SKEW_SECONDS = 300;
  private static readonly NONCE_TTL_SECONDS = 600;

  public static loadServiceKeys(): Partial<Record<ServiceSlug, string>> {
    const raw = process.env.OBSERVATORY_HMAC_KEYS_JSON?.trim();
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Partial<Record<ServiceSlug, string>>;
      }
      return {};
    } catch {
      return {};
    }
  }

  public static getServiceSecret(serviceSlug: ServiceSlug): string | null {
    const map = HmacRequestVerifier.loadServiceKeys();
    const fromJson = map[serviceSlug]?.trim();
    if (fromJson) return fromJson;

    const envKey = `OBSERVATORY_HMAC_${serviceSlug.toUpperCase().replace(/-/g, '_')}`;
    const fromEnv = process.env[envKey]?.trim();
    return fromEnv || null;
  }

  public static signOutgoingHeaders(
    serviceSlug: ServiceSlug,
    secret: string,
    bodyString = ''
  ): Record<string, string> {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = crypto.randomBytes(16).toString('hex');
    const canonical = `${timestamp}.${nonce}.${bodyString}`;
    const signature = crypto
      .createHmac('sha256', secret)
      .update(canonical)
      .digest('hex');

    return {
      'X-Observatory-Service': serviceSlug,
      'X-Observatory-Timestamp': timestamp,
      'X-Observatory-Nonce': nonce,
      'X-Observatory-Signature': `sha256=${signature}`,
    };
  }

  public static verifySignatureOnly(params: {
    secret: string;
    timestampHeader: string;
    nonceHeader: string;
    signatureHeader: string;
    rawBody: string;
    nowSeconds?: number;
  }): { valid: boolean; reason?: string } {
    const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
    const ts = Number.parseInt(params.timestampHeader || '', 10);

    if (!Number.isFinite(ts) || Math.abs(nowSec - ts) > HmacRequestVerifier.MAX_SKEW_SECONDS) {
      return { valid: false, reason: 'timestamp_expired_or_invalid' };
    }

    const nonce = (params.nonceHeader || '').trim();
    if (!/^[a-f0-9]{16,64}$/i.test(nonce)) {
      return { valid: false, reason: 'invalid_nonce' };
    }

    const providedRaw = (params.signatureHeader || '').trim();
    const providedHex = providedRaw.startsWith('sha256=')
      ? providedRaw.slice(7).trim()
      : providedRaw;

    if (!/^[a-f0-9]{64}$/i.test(providedHex)) {
      return { valid: false, reason: 'invalid_signature_format' };
    }

    const canonical = `${ts}.${nonce}.${params.rawBody}`;
    const expectedHex = crypto
      .createHmac('sha256', params.secret)
      .update(canonical)
      .digest('hex');

    const a = Buffer.from(providedHex.toLowerCase(), 'utf8');
    const b = Buffer.from(expectedHex.toLowerCase(), 'utf8');

    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'signature_mismatch' };
    }

    return { valid: true };
  }

  public static async verifyAndConsumeNonce(params: {
    storage: IObservatoryStoragePort;
    buffer?: ITelemetryBufferPort;
    serviceSlug: ServiceSlug;
    timestampHeader: string;
    nonceHeader: string;
    signatureHeader: string;
    rawBody: string;
  }): Promise<{ ok: boolean; reason?: string }> {
    const secret = HmacRequestVerifier.getServiceSecret(params.serviceSlug);
    if (!secret) {
      return { ok: false, reason: 'service_secret_not_configured' };
    }

    const sigCheck = HmacRequestVerifier.verifySignatureOnly({
      secret,
      timestampHeader: params.timestampHeader,
      nonceHeader: params.nonceHeader,
      signatureHeader: params.signatureHeader,
      rawBody: params.rawBody,
    });

    if (!sigCheck.valid) {
      return { ok: false, reason: sigCheck.reason };
    }

    const nonceHash = crypto
      .createHash('sha256')
      .update(`${params.serviceSlug}:${params.nonceHeader}`)
      .digest('hex')
      .slice(0, 32);

    const nonceAccepted =
      params.buffer && params.buffer.backendKind === 'upstash_redis'
        ? await params.buffer.consumeReplayNonce(nonceHash, HmacRequestVerifier.NONCE_TTL_SECONDS)
        : await params.storage.consumeReplayNonce(
            `nonce:${nonceHash}`,
            HmacRequestVerifier.NONCE_TTL_SECONDS
          );

    if (!nonceAccepted) {
      return { ok: false, reason: 'replay_detected' };
    }

    return { ok: true };
  }
}
