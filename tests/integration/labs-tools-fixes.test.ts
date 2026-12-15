import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WhatsAppStickerExifService } from '../../apps/labs/src/whatsapp-sticker/infrastructure/WhatsAppStickerExifService.ts';
import { MediaSourceUrl } from '../../apps/labs/src/media-downloader/domain/value-objects/MediaSourceUrl.ts';
import { ServerlessMediaExtractor } from '../../apps/labs/src/media-downloader/infrastructure/ServerlessMediaExtractor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

function makeMinimalWebp(fourcc: 'VP8 ' | 'VP8L', payloadBytes = 12): ArrayBuffer {
  const padded = payloadBytes + (payloadBytes % 2);
  const totalSize = 4 + 8 + padded;
  const buf = new ArrayBuffer(8 + totalSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  view.setUint32(4, totalSize, true);
  bytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  for (let i = 0; i < 4; i++) {
    bytes[12 + i] = fourcc.charCodeAt(i);
  }
  view.setUint32(16, payloadBytes, true);
  return buf;
}

function listChunkFourccs(buf: ArrayBuffer): { fourccs: string[]; vp8xFlags: number | null } {
  const bytes = new Uint8Array(buf);
  const view = new DataView(buf);
  const fourccs: string[] = [];
  let vp8xFlags: number | null = null;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const fourcc = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const size = view.getUint32(offset + 4, true);
    fourccs.push(fourcc);
    if (fourcc === 'VP8X') {
      vp8xFlags = bytes[offset + 8];
    }
    offset += 8 + size + (size % 2);
  }
  return { fourccs, vp8xFlags };
}

test('WhatsAppStickerExifService: omits Alpha flag on opaque VP8 and sets it on VP8L', () => {
  const opaqueWebp = makeMinimalWebp('VP8 ');
  const outOpaque = WhatsAppStickerExifService.injectWhatsAppExif(opaqueWebp, {
    packName: 'Test',
    authorName: 'Yesode',
  });
  const parsedOpaque = listChunkFourccs(outOpaque);
  assert.deepEqual(parsedOpaque.fourccs, ['VP8X', 'VP8 ', 'EXIF']);
  assert.equal(parsedOpaque.vp8xFlags, 0x08);

  const alphaWebp = makeMinimalWebp('VP8L');
  const outAlpha = WhatsAppStickerExifService.injectWhatsAppExif(alphaWebp, {
    packName: 'Test',
    authorName: 'Yesode',
  });
  const parsedAlpha = listChunkFourccs(outAlpha);
  assert.deepEqual(parsedAlpha.fourccs, ['VP8X', 'VP8L', 'EXIF']);
  assert.equal(parsedAlpha.vp8xFlags, 0x18);
});

test('WhatsAppStickerExifService: buildAnimatedWebp produces VP8X + ANIM + ANMF[] + EXIF', () => {
  const f1 = makeMinimalWebp('VP8 ', 10);
  const f2 = makeMinimalWebp('VP8 ', 14);
  const f3 = makeMinimalWebp('VP8 ', 12);

  const animated = WhatsAppStickerExifService.buildAnimatedWebp(
    [
      { buffer: f1, durationMs: 100 },
      { buffer: f2, durationMs: 100 },
      { buffer: f3, durationMs: 100 },
    ],
    { packName: 'Anim', authorName: 'Yesode' }
  );

  const parsed = listChunkFourccs(animated);
  assert.deepEqual(parsed.fourccs, ['VP8X', 'ANIM', 'ANMF', 'ANMF', 'ANMF', 'EXIF']);
  assert.equal(parsed.vp8xFlags, 0x0a); // 0x02 (ANIM) | 0x08 (EXIF)
});

test('MediaSourceUrl: extracts X /video/N index and Facebook targets', () => {
  assert.equal(
    MediaSourceUrl.extractTweetVideoIndex(
      'https://x.com/nowhere__x9/status/2132307634216898977/video/1'
    ),
    0
  );
  assert.equal(
    MediaSourceUrl.extractTweetVideoIndex(
      'https://x.com/user/status/123456789/video/2'
    ),
    1
  );

  const reel = MediaSourceUrl.create(
    'https://www.facebook.com/reel/1478605780322062?locale=pt_BR'
  );
  assert.equal(reel.platform, 'facebook');
  assert.ok(!reel.url.includes('locale='));
  assert.equal(MediaSourceUrl.extractFacebookTarget(reel.url)?.kind, 'reel');

  const story = MediaSourceUrl.extractFacebookTarget(
    'https://www.facebook.com/stories/1078503522341831/UzpfSVNDOjE2/'
  );
  assert.equal(story?.kind, 'story');
});

test('ServerlessMediaExtractor: filters out m3u8 in X variants and extracts Facebook MP4 from HTML', () => {
  const picked = ServerlessMediaExtractor.pickBestMp4VariantUrl(
    [
      { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/ext/1.m3u8' },
      { content_type: 'video/mp4', bitrate: 832000, url: 'https://video.twimg.com/ext/low.mp4' },
      { content_type: 'video/mp4', bitrate: 2176000, url: 'https://video.twimg.com/ext/hd.mp4' },
    ],
    'https://video.twimg.com/ext/1.m3u8'
  );
  assert.equal(picked, 'https://video.twimg.com/ext/hd.mp4');

  assert.equal(
    ServerlessMediaExtractor.pickBestMp4VariantUrl(undefined, 'https://video.twimg.com/ext/1.m3u8'),
    null
  );

  const fbHtml = `
    <script>
      {"browser_native_hd_url":"https:\\/\\/video.fbcdn.net\\/v\\/t42.1790-2\\/123_n.mp4?efg=1&amp;oh=abc"}
    </script>
  `;
  assert.equal(
    ServerlessMediaExtractor.extractFacebookVideoUrlFromHtml(fbHtml),
    'https://video.fbcdn.net/v/t42.1790-2/123_n.mp4?efg=1&oh=abc'
  );
});

test('MediaDownloaderWorkspace.scss: uses real design tokens with zero dark-leak or undefined CSS vars', () => {
  const scssPath = path.join(
    REPO_ROOT,
    'apps/labs/src/media-downloader/presentation/components/MediaDownloaderWorkspace.scss'
  );
  const content = fs.readFileSync(scssPath, 'utf8');

  assert.match(content, /@use\s+['"]tokens['"]\s+as\s+\*;/);
  assert.doesNotMatch(content, /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\.2\s*\)/);
  assert.doesNotMatch(content, /Times New Roman/i);
  assert.doesNotMatch(content, /var\(--card-bg\)/);
  assert.doesNotMatch(content, /var\(--bg-surface\)/);
  assert.doesNotMatch(content, /var\(--text-primary\)/);
  assert.doesNotMatch(content, /var\(--text-secondary\)/);
  assert.doesNotMatch(content, /var\(--accent\)/);
});
