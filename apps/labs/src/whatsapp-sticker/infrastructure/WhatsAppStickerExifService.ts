/**
 * Infrastructure service for generating official WhatsApp EXIF metadata in WebP files.
 * O WhatsApp exige que figurinhas (stickers) contenham um chunk 'EXIF' dentro do contêiner RIFF/WebP
 * with identification tag 0x5741 ("AW") and UTF-8 encoded JSON payload.
 * Sem esse chunk EXIF, o WhatsApp trata o WebP como imagem comum, sem habilitar o comportamento nativo de figurinha.
 */

export interface StickerMetadata {
  packName?: string;
  authorName?: string;
  emojis?: string[];
}

export interface WebpChunk {
  fourcc: string;
  data: Uint8Array;
}

export interface AnimatedWebpFrame {
  buffer: ArrayBuffer;
  durationMs: number;
}

export class WhatsAppStickerExifService {
  private static parseRiffChunks(webpBuffer: ArrayBuffer): WebpChunk[] {
    const view = new DataView(webpBuffer);
    const bytes = new Uint8Array(webpBuffer);

    if (bytes.byteLength < 12) {
      throw new Error('Provided file is not a valid WebP.');
    }

    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const webp = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (riff !== 'RIFF' || webp !== 'WEBP') {
      throw new Error('Provided file is not a valid WebP.');
    }

    const chunks: WebpChunk[] = [];
    let offset = 12;

    while (offset + 8 <= bytes.length) {
      const fourcc = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      );
      const chunkSize = view.getUint32(offset + 4, true);
      const paddedSize = chunkSize + (chunkSize % 2);
      const payload = bytes.slice(offset + 8, offset + 8 + chunkSize);
      chunks.push({ fourcc, data: payload });
      offset += 8 + paddedSize;
    }

    return chunks;
  }

  private static assembleRiffWebp(chunks: WebpChunk[]): ArrayBuffer {
    let totalPayloadSize = 4; // 'WEBP'
    for (const chunk of chunks) {
      const pLen = chunk.data.length;
      totalPayloadSize += 8 + pLen + (pLen % 2);
    }

    const outBuffer = new ArrayBuffer(8 + totalPayloadSize);
    const outView = new DataView(outBuffer);
    const outBytes = new Uint8Array(outBuffer);

    outBytes.set([0x52, 0x49, 0x46, 0x46], 0); // 'RIFF'
    outView.setUint32(4, totalPayloadSize, true);
    outBytes.set([0x57, 0x45, 0x42, 0x50], 8); // 'WEBP'

    let writeOffset = 12;
    for (const chunk of chunks) {
      for (let i = 0; i < 4; i++) {
        outBytes[writeOffset + i] = chunk.fourcc.charCodeAt(i);
      }
      outView.setUint32(writeOffset + 4, chunk.data.length, true);
      outBytes.set(chunk.data, writeOffset + 8);

      const pLen = chunk.data.length;
      if (pLen % 2 !== 0) {
        outBytes[writeOffset + 8 + pLen] = 0x00;
      }
      writeOffset += 8 + pLen + (pLen % 2);
    }

    return outBuffer;
  }

  private static buildVp8xChunk(flags: number, width = 512, height = 512): WebpChunk {
    const vp8xData = new Uint8Array(10);
    vp8xData[0] = flags;
    const w = Math.max(0, width - 1);
    const h = Math.max(0, height - 1);
    vp8xData[4] = w & 0xff;
    vp8xData[5] = (w >> 8) & 0xff;
    vp8xData[6] = (w >> 16) & 0xff;
    vp8xData[7] = h & 0xff;
    vp8xData[8] = (h >> 8) & 0xff;
    vp8xData[9] = (h >> 16) & 0xff;
    return { fourcc: 'VP8X', data: vp8xData };
  }

  /**
   * Builds the Little-Endian TIFF binary payload recognized by WhatsApp.
   */
  public static createTiffExifPayload(metadata: StickerMetadata = {}): Uint8Array {
    const pack = metadata.packName || 'Yesode Stickers';
    const author = metadata.authorName || 'Yesode House Coding';
    const emojis = metadata.emojis && metadata.emojis.length > 0 ? metadata.emojis : ['✨', '🚀'];

    const json = JSON.stringify({
      'sticker-pack-id': `yesode-${Date.now()}`,
      'sticker-pack-name': pack,
      'sticker-pack-publisher': author,
      'emojis': emojis,
      'android-app-store-link': 'https://yesode.com.br',
      'ios-app-store-link': 'https://yesode.com.br',
    });

    const jsonBytes = new TextEncoder().encode(json);
    const jsonLen = jsonBytes.length;

    // TIFF Header:
    // 0x49, 0x49: "II" (Intel Little-Endian)
    // 0x2A, 0x00: Marcador TIFF 42
    // 0x08, 0x00, 0x00, 0x00: Offset of 1st IFD (8 bytes after start)
    // 0x01, 0x00: Directory entry count (1 tag)
    // AW Tag (0x41, 0x57): WhatsApp proprietary tag
    // 0x07, 0x00: Tipo 7 (UNDEFINED)
    // 4 bytes: Tamanho dos dados JSON
    // 4 bytes: JSON data offset from TIFF start = 8 + 2 + 12 + 4 = 26 (0x1A)
    // 4 bytes: Next IFD = 0x00, 0x00, 0x00, 0x00 (no further IFDs)
    const tiffHeader = new Uint8Array([
      0x49, 0x49, 0x2A, 0x00,
      0x08, 0x00, 0x00, 0x00,
      0x01, 0x00,
      0x41, 0x57,
      0x07, 0x00,
      jsonLen & 0xFF, (jsonLen >> 8) & 0xFF, (jsonLen >> 16) & 0xFF, (jsonLen >> 24) & 0xFF,
      0x1A, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00,
    ]);

    const exifPayload = new Uint8Array(tiffHeader.length + jsonLen);
    exifPayload.set(tiffHeader, 0);
    exifPayload.set(jsonBytes, tiffHeader.length);

    return exifPayload;
  }

  /**
   * Injeta o chunk EXIF dentro do buffer de imagem WebP, garantindo contêiner estendido com VP8X.
   */
  public static injectWhatsAppExif(webpBuffer: ArrayBuffer, metadata?: StickerMetadata): ArrayBuffer {
    const parsedChunks = this.parseRiffChunks(webpBuffer);
    const exifPayload = this.createTiffExifPayload(metadata);
    const chunks: WebpChunk[] = [];

    let hasVp8x = false;
    let hasAlpha = false;

    for (const chunk of parsedChunks) {
      if (chunk.fourcc === 'EXIF') {
        // Remove EXIF legado, se houver
        continue;
      }
      if (chunk.fourcc === 'ALPH' || chunk.fourcc === 'VP8L') {
        hasAlpha = true;
      }
      if (chunk.fourcc === 'VP8X') {
        hasVp8x = true;
        const modified = new Uint8Array(chunk.data);
        // Ativa flag de Exif (bit 3: 0x08), preservando ANIM (0x02) e Alpha (0x10) se já definidos
        modified[0] |= 0x08;
        chunks.push({ fourcc: 'VP8X', data: modified });
      } else {
        chunks.push(chunk);
      }
    }

    if (!hasVp8x) {
      // Bit 3 (0x08) = Exif; Bit 4 (0x10) = Alpha somente quando houver chunk ALPH ou VP8L
      const flags = hasAlpha ? 0x18 : 0x08;
      chunks.unshift(this.buildVp8xChunk(flags, 512, 512));
    }

    chunks.push({ fourcc: 'EXIF', data: exifPayload });

    return this.assembleRiffWebp(chunks);
  }

  /**
   * Constrói um WebP animado (VP8X + ANIM + ANMF[] + EXIF) a partir de frames WebP individuais 512x512.
   */
  public static buildAnimatedWebp(
    frames: AnimatedWebpFrame[],
    metadata?: StickerMetadata,
    width = 512,
    height = 512
  ): ArrayBuffer {
    if (frames.length === 0) {
      throw new Error('At least one frame is required to build an animated WebP.');
    }
    if (frames.length === 1) {
      return this.injectWhatsAppExif(frames[0].buffer, metadata);
    }

    let hasAnyAlpha = false;
    const anmfChunks: WebpChunk[] = [];

    for (const frame of frames) {
      const frameChunks = this.parseRiffChunks(frame.buffer);
      const payloadChunks = frameChunks.filter(
        (c) => c.fourcc === 'ALPH' || c.fourcc === 'VP8 ' || c.fourcc === 'VP8L'
      );

      if (payloadChunks.length === 0) {
        continue;
      }

      if (payloadChunks.some((c) => c.fourcc === 'ALPH' || c.fourcc === 'VP8L')) {
        hasAnyAlpha = true;
      }

      let subChunksSize = 0;
      for (const sc of payloadChunks) {
        subChunksSize += 8 + sc.data.length + (sc.data.length % 2);
      }

      const anmfData = new Uint8Array(16 + subChunksSize);
      const anmfView = new DataView(anmfData.buffer);

      // Frame X = 0 (bytes 0..2), Frame Y = 0 (bytes 3..5)
      const wMinus1 = Math.max(0, width - 1);
      const hMinus1 = Math.max(0, height - 1);
      anmfData[6] = wMinus1 & 0xff;
      anmfData[7] = (wMinus1 >> 8) & 0xff;
      anmfData[8] = (wMinus1 >> 16) & 0xff;
      anmfData[9] = hMinus1 & 0xff;
      anmfData[10] = (hMinus1 >> 8) & 0xff;
      anmfData[11] = (hMinus1 >> 16) & 0xff;

      const durMs = Math.max(10, Math.min(0xffffff, Math.round(frame.durationMs)));
      anmfData[12] = durMs & 0xff;
      anmfData[13] = (durMs >> 8) & 0xff;
      anmfData[14] = (durMs >> 16) & 0xff;
      // Dispose to background (0x01) + Do not blend (0x02) = 0x03
      anmfData[15] = 0x03;

      let writePos = 16;
      for (const sc of payloadChunks) {
        for (let i = 0; i < 4; i++) {
          anmfData[writePos + i] = sc.fourcc.charCodeAt(i);
        }
        anmfView.setUint32(writePos + 4, sc.data.length, true);
        anmfData.set(sc.data, writePos + 8);
        if (sc.data.length % 2 !== 0) {
          anmfData[writePos + 8 + sc.data.length] = 0x00;
        }
        writePos += 8 + sc.data.length + (sc.data.length % 2);
      }

      anmfChunks.push({ fourcc: 'ANMF', data: anmfData });
    }

    if (anmfChunks.length === 0) {
      throw new Error('No valid WebP image frames found.');
    }

    // VP8X: Animation (0x02) + Exif (0x08) + optional Alpha (0x10)
    const vp8xFlags = 0x02 | 0x08 | (hasAnyAlpha ? 0x10 : 0x00);
    const vp8xChunk = this.buildVp8xChunk(vp8xFlags, width, height);

    // ANIM chunk: 4 bytes BGRA (0x00000000 transparent) + 2 bytes loop count (0 = infinite)
    const animChunk: WebpChunk = {
      fourcc: 'ANIM',
      data: new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
    };

    const exifChunk: WebpChunk = {
      fourcc: 'EXIF',
      data: this.createTiffExifPayload(metadata),
    };

    return this.assembleRiffWebp([vp8xChunk, animChunk, ...anmfChunks, exifChunk]);
  }

  /**
   * Converte um DataURL gerado pelo Canvas em um Blob final pronto com EXIF oficial do WhatsApp.
   */
  public static async processCanvasDataUrl(dataUrl: string, metadata?: StickerMetadata): Promise<Blob> {
    const res = await fetch(dataUrl);
    const rawBuffer = await res.arrayBuffer();
    const finalBuffer = this.injectWhatsAppExif(rawBuffer, metadata);
    return new Blob([finalBuffer], { type: 'image/webp' });
  }
}

