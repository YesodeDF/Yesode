// Authenticated Cloudflare Email Worker for social@yesode.com (v2 HMAC-SHA256).
// Disabled until DNS/MX cutover is explicitly approved.
export interface Env {
  INBOUND_URL: string;
  INBOUND_HMAC_KEY_HEX: string;
}

async function hmacSha256Hex(keyHex: string, data: Uint8Array): Promise<string> {
  const keyBytes = new Uint8Array(keyHex.match(/.{2}/g)!.map((b) => parseInt(b, 16)));
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default {
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    if (message.to.toLowerCase() !== 'social@yesode.com') {
      message.setReject('Recipient not accepted');
      return;
    }
    const rawBuf = new Uint8Array(await new Response(message.raw).arrayBuffer());
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const nonce = crypto.randomUUID().replace(/-/g, '');
    const deliveryId = crypto.randomUUID();
    const authHeader = message.headers.get('authentication-results') || 'none';
    const bodyHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', rawBuf)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const canonical = new TextEncoder().encode(
      `v2|${timestamp}|${nonce}|${message.from}|${message.to}|${deliveryId}|${authHeader}|${bodyHash}`,
    );
    const signature = await hmacSha256Hex(env.INBOUND_HMAC_KEY_HEX, canonical);

    const res = await fetch(env.INBOUND_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'message/rfc822',
        'X-Yesode-Version': 'v2',
        'X-Yesode-Timestamp': timestamp,
        'X-Yesode-Nonce': nonce,
        'X-Yesode-Signature': signature,
        'X-Yesode-Envelope-From': message.from,
        'X-Yesode-Envelope-To': message.to,
        'X-Yesode-Delivery-Id': deliveryId,
        'X-Yesode-Authentication': authHeader,
      },
      body: rawBuf,
    });
    if (!res.ok && res.status !== 204) {
      message.setReject('Temporary delivery failure');
    }
  },
};
