// Development-only SNI TCP passthrough router on Windows for RFC 2606 .test domains.
// Routes TLS traffic WITHOUT decrypting or touching private keys:
//   identity.yesode.test:<port> -> 127.0.0.1:18448 (SSH tunnel to VM issuer-proxy)
//   inbox.yesode.test:<port>    -> 127.0.0.1:18449 (SSH tunnel to VM dev-inbox HTTPS)
//   mail.yesode.test:<port>     -> 127.0.0.1:5177  (local Vite HTTPS dev server)
import net from 'node:net';

const LISTEN_PORT = Number(process.env.YESODE_DEV_HTTPS_PORT || '8443');
const ROUTES = new Map([
  ['identity.yesode.test', Number(process.env.YESODE_TUNNEL_IDENTITY_PORT || '18448')],
  ['inbox.yesode.test', Number(process.env.YESODE_TUNNEL_INBOX_PORT || '18449')],
  ['mail.yesode.test', Number(process.env.YESODE_LOCAL_MAIL_PORT || '5177')],
]);

function extractSni(buf) {
  if (buf.length < 5 || buf[0] !== 0x16) return null; // TLS Handshake
  const recordLen = buf.readUInt16BE(3);
  if (buf.length < 5 + recordLen) return undefined; // Wait for more bytes
  let pos = 5;
  if (buf[pos] !== 0x01) return null; // ClientHello
  pos += 4 + 2 + 32; // header + version + random
  if (pos >= buf.length) return null;
  const sessionIdLen = buf[pos];
  pos += 1 + sessionIdLen;
  if (pos + 2 > buf.length) return null;
  const cipherLen = buf.readUInt16BE(pos);
  pos += 2 + cipherLen;
  if (pos + 1 > buf.length) return null;
  const compLen = buf[pos];
  pos += 1 + compLen;
  if (pos + 2 > buf.length) return null;
  const extEnd = pos + 2 + buf.readUInt16BE(pos);
  pos += 2;
  while (pos + 4 <= extEnd && pos + 4 <= buf.length) {
    const extType = buf.readUInt16BE(pos);
    const extLen = buf.readUInt16BE(pos + 2);
    pos += 4;
    if (extType === 0x0000 && pos + 5 <= buf.length) {
      const nameType = buf[pos + 2];
      const nameLen = buf.readUInt16BE(pos + 3);
      if (nameType === 0x00 && pos + 5 + nameLen <= buf.length) {
        return buf.subarray(pos + 5, pos + 5 + nameLen).toString('ascii').toLowerCase();
      }
    }
    pos += extLen;
  }
  return null;
}

const server = net.createServer((client) => {
  let buffered = Buffer.alloc(0);
  let upstream = null;

  const onData = (chunk) => {
    if (upstream) return;
    buffered = Buffer.concat([buffered, chunk]);
    if (buffered.length > 16384) {
      client.destroy();
      return;
    }
    const sni = extractSni(buffered);
    if (sni === undefined) return;
    const targetPort = sni ? ROUTES.get(sni) : undefined;
    if (!targetPort) {
      client.destroy();
      return;
    }
    client.off('data', onData);
    upstream = net.connect({ host: '127.0.0.1', port: targetPort });
    upstream.on('error', () => client.destroy());
    client.on('error', () => upstream.destroy());
    upstream.write(buffered);
    buffered = Buffer.alloc(0);
    client.pipe(upstream);
    upstream.pipe(client);
  };

  client.on('data', onData);
  client.on('error', () => client.destroy());
});

server.listen(LISTEN_PORT, '127.0.0.1', () => {
  console.log(`[yesode-dev-sni] https://{mail,identity,inbox}.yesode.test:${LISTEN_PORT} ready`);
});
