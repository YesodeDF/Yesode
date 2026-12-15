import type {
  DownloadFormat,
  DownloadProfile,
} from '../domain/value-objects/MediaCompatibilityProfile.ts';
import { MediaSourceUrl } from '../domain/value-objects/MediaSourceUrl.ts';
import { MediaSecurityError } from '../domain/exceptions/MediaErrors.ts';

export interface ServerlessMediaInfo {
  title: string;
  duration: number;
  thumbnail: string;
  uploader: string;
}

export interface ServerlessDownloadResult {
  buffer: Buffer;
  title: string;
  contentType: string;
  extension: string;
}

export interface ResolvedMediaStream {
  streamUrl: string;
  title: string;
  contentType: string;
  extension: string;
  contentLength?: number;
  requestHeaders: Record<string, string>;
  browserDirectSafe: boolean;
}

const DEFAULT_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const DISCORD_CRAWLER_UA = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const REQUEST_TIMEOUT_MS = 12000;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractMetaTag(html: string, propertyName: string): string {
  const escaped = propertyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta\\s+[^>]*(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']+)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta\\s+[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function resolveAbsoluteUrl(candidate: string, baseUrl: string): string {
  try {
    return new URL(candidate, baseUrl).toString();
  } catch {
    return candidate;
  }
}

function assertSafeExternalUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new MediaSecurityError('Extracted media URL is invalid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new MediaSecurityError('Only HTTPS media streams are allowed.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '::1' ||
    host.startsWith('fe80:') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^0\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new MediaSecurityError('Blocked private or internal media host.');
  }
  return parsed.toString();
}

/**
 * 100% native Node.js extractor (Zero Python / Zero External Binaries)
 * Projetado especificamente para rodar no runtime Serverless da Vercel e como fallback local.
 */
export class ServerlessMediaExtractor {
  private static async probeStreamHeaders(
    streamUrl: string,
    headers: Record<string, string>
  ): Promise<{ contentLength?: number; contentType?: string; finalUrl?: string }> {
    try {
      const headRes = await fetch(streamUrl, {
        method: 'HEAD',
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      if (headRes.ok) {
        const rawLen = headRes.headers.get('content-length');
        const parsedLen = rawLen ? Number(rawLen) : NaN;
        return {
          contentLength: Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined,
          contentType: headRes.headers.get('content-type') || undefined,
          finalUrl: headRes.url || streamUrl,
        };
      }
    } catch {
      // Some servers return 405 on HEAD; fallback to minimal Range GET
    }

    try {
      const rangeRes = await fetch(streamUrl, {
        method: 'GET',
        headers: { ...headers, Range: 'bytes=0-0' },
        redirect: 'follow',
        signal: AbortSignal.timeout(8000),
      });
      const contentRange = rangeRes.headers.get('content-range');
      const totalFromRange = contentRange?.match(/\/(\d+)$/)?.[1];
      const rawLen = totalFromRange || rangeRes.headers.get('content-length');
      const ct = rangeRes.headers.get('content-type') || undefined;
      const finalUrl = rangeRes.url || streamUrl;
      await rangeRes.body?.cancel().catch(() => {});

      const parsedLen = rawLen ? Number(rawLen) : NaN;
      return {
        contentLength: Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined,
        contentType: ct,
        finalUrl,
      };
    } catch {
      return {};
    }
  }

  private static async fetchYouTubePlayer(videoId: string): Promise<{
    playerData: any;
    userAgent: string;
  }> {
    let visitorData = '';
    try {
      const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: {
          'User-Agent': DEFAULT_BROWSER_UA,
          Cookie: 'SOCS=CAI; PREF=hl=en&tz=UTC',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (watchRes.ok) {
        const html = await watchRes.text();
        const visitorMatch =
          html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/) ||
          html.match(/"visitorData"\s*:\s*"([^"]+)"/);
        if (visitorMatch) {
          visitorData = visitorMatch[1];
        }
      }
    } catch {
      // Continue even if the watch page fails
    }

    const clients = [
      {
        id: '5',
        ctx: {
          clientName: 'IOS',
          clientVersion: '19.45.4',
          deviceMake: 'Apple',
          deviceModel: 'iPhone16,2',
          osName: 'iPhone',
          osVersion: '18.0.0.22A3354',
          userAgent:
            'com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_0_0 like Mac OS X; en_US)',
        },
      },
      {
        id: '28',
        ctx: {
          clientName: 'ANDROID_VR',
          clientVersion: '1.65.10',
          deviceMake: 'Oculus',
          deviceModel: 'Quest 3',
          androidSdkVersion: 32,
          userAgent:
            'com.google.android.apps.youtube.vr.oculus/1.65.10 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
          osName: 'Android',
          osVersion: '12L',
        },
      },
      {
        id: '85',
        ctx: {
          clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER',
          clientVersion: '2.0',
          userAgent:
            'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.109 TV Safari/537.36',
          thirdParty: {
            embedUrl: 'https://www.youtube.com/',
          },
        },
      },
      {
        id: '56',
        ctx: {
          clientName: 'WEB_EMBEDDED_PLAYER',
          clientVersion: '1.20241201.00.00',
          userAgent: DEFAULT_BROWSER_UA,
          thirdParty: {
            embedUrl: 'https://www.youtube.com/',
          },
        },
      },
      {
        id: '3',
        ctx: {
          clientName: 'ANDROID',
          clientVersion: '21.02.35',
          androidSdkVersion: 30,
          userAgent:
            'com.google.android.youtube/21.02.35 (Linux; U; Android 11) gzip',
          osName: 'Android',
          osVersion: '11',
        },
      },
    ];

    let lastReason = '';

    for (const client of clients) {
      try {
        const { thirdParty, ...clientCtx } = client.ctx as Record<string, any>;
        const res = await fetch(
          'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': client.ctx.userAgent,
              'X-YouTube-Client-Name': client.id,
              'X-YouTube-Client-Version': client.ctx.clientVersion,
              Origin: 'https://www.youtube.com',
              ...(visitorData ? { 'X-Goog-Visitor-Id': visitorData } : {}),
            },
            body: JSON.stringify({
              videoId,
              contentCheckOk: true,
              racyCheckOk: true,
              context: {
                client: {
                  ...clientCtx,
                  hl: 'en',
                  timeZone: 'UTC',
                  utcOffsetMinutes: 0,
                  ...(visitorData ? { visitorData } : {}),
                },
                ...(thirdParty ? { thirdParty } : {}),
              },
            }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          }
        );

        if (!res.ok) continue;
        const data = await res.json();
        const status = data?.playabilityStatus?.status;
        if (status && status !== 'OK' && data?.playabilityStatus?.reason) {
          lastReason = String(data.playabilityStatus.reason);
        }
        const hasStreams =
          (data?.streamingData?.formats?.length || 0) > 0 ||
          (data?.streamingData?.adaptiveFormats?.length || 0) > 0;

        if (hasStreams) {
          return { playerData: data, userAgent: client.ctx.userAgent };
        }
      } catch {
        continue;
      }
    }

    throw new Error(lastReason || 'Unable to extract YouTube streams for this video.');
  }

  private static async resolveYouTubePipedStream(
    videoId: string,
    format: DownloadFormat
  ): Promise<ResolvedMediaStream | null> {
    const pipedInstances = [
      'https://pipedapi.kavin.rocks',
      'https://pipedapi.adminforge.de',
      'https://pipedapi.ducks.party',
      'https://pipedapi.tokhmi.xyz',
    ];
    for (const instance of pipedInstances) {
      try {
        const pRes = await fetch(`${instance}/streams/${videoId}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; YesodeMediaEngine/1.0)' },
          signal: AbortSignal.timeout(7000),
        });
        if (!pRes.ok) continue;
        const pData = await pRes.json();
        const streams: any[] =
          format === 'audio_only' ? pData?.audioStreams || [] : pData?.videoStreams || [];
        const chosen =
          streams.find((s) => !s.videoOnly && (s.format === 'MPEG_4' || s.mimeType?.includes('mp4'))) ||
          streams.find((s) => s.url) ||
          streams[0];
        if (chosen?.url) {
          return {
            streamUrl: chosen.url,
            title: pData?.title || `youtube-${videoId}`,
            contentType: format === 'audio_only' ? 'audio/mp4' : 'video/mp4',
            extension: format === 'audio_only' ? 'm4a' : 'mp4',
            contentLength: Number(chosen.contentLength || 0) || undefined,
            requestHeaders: { 'User-Agent': DEFAULT_BROWSER_UA },
            browserDirectSafe: false,
          };
        }
      } catch {
        continue;
      }
    }

    const invidiousInstances = [
      'https://inv.nadeko.net',
      'https://invidious.nerdvpn.de',
      'https://yewtu.be',
    ];
    for (const instance of invidiousInstances) {
      try {
        const iRes = await fetch(`${instance}/api/v1/videos/${videoId}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; YesodeMediaEngine/1.0)' },
          signal: AbortSignal.timeout(7000),
        });
        if (!iRes.ok) continue;
        const iData = await iRes.json();
        let chosenUrl = '';
        if (format === 'audio_only') {
          const audioList: any[] = iData?.adaptiveFormats || [];
          const audio =
            audioList.find((f) => f.type?.includes('audio/mp4') && f.url) ||
            audioList.find((f) => f.type?.startsWith('audio/') && f.url);
          chosenUrl = audio?.url || '';
        } else {
          const muxedList: any[] = iData?.formatStreams || [];
          const muxed =
            muxedList.find((f) => f.container === 'mp4' && f.url) ||
            muxedList.find((f) => f.url);
          chosenUrl = muxed?.url || '';
        }
        if (chosenUrl) {
          return {
            streamUrl: chosenUrl,
            title: iData?.title || `youtube-${videoId}`,
            contentType: format === 'audio_only' ? 'audio/mp4' : 'video/mp4',
            extension: format === 'audio_only' ? 'm4a' : 'mp4',
            requestHeaders: { 'User-Agent': DEFAULT_BROWSER_UA },
            browserDirectSafe: false,
          };
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  public static pickBestMp4VariantUrl(
    variants: Array<{ content_type?: string; bitrate?: number; url?: string }> | undefined,
    fallbackUrl?: string
  ): string | null {
    if (Array.isArray(variants) && variants.length > 0) {
      const mp4s = variants
        .filter(
          (v) =>
            v?.url &&
            (v.content_type === 'video/mp4' ||
              (!v.content_type && /\.mp4(\?|$)/i.test(v.url))) &&
            !/\.m3u8(\?|$)/i.test(v.url)
        )
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      if (mp4s.length > 0 && mp4s[0].url) {
        return mp4s[0].url;
      }
    }
    if (fallbackUrl && !/\.m3u8(\?|$)/i.test(fallbackUrl)) {
      return fallbackUrl;
    }
    return null;
  }

  private static async fetchTwitterMedia(
    tweetId: string,
    videoIndex: number | null = null
  ): Promise<{
    title: string;
    duration: number;
    thumbnail: string;
    uploader: string;
    videoUrl: string;
  }> {
    try {
      const fxRes = await fetch(`https://api.fxtwitter.com/status/${tweetId}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; YesodeMediaEngine/1.0)',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (fxRes.ok) {
        const fxData = await fxRes.json();
        const tweet = fxData?.tweet;
        const videosList: any[] =
          tweet?.media?.videos ||
          (tweet?.media?.all || []).filter((m: any) => m.type === 'video' || m.type === 'gif');
        const pickedIndex =
          videoIndex !== null && videoIndex >= 0 && videoIndex < videosList.length
            ? videoIndex
            : 0;
        const video = videosList[pickedIndex] || videosList[0];
        const mp4Url = this.pickBestMp4VariantUrl(video?.variants, video?.url);

        if (mp4Url) {
          return {
            title:
              (tweet?.text ? tweet.text.slice(0, 60).trim() : '') ||
              `x-video-${tweetId}`,
            duration: Math.round(video?.duration || 0),
            thumbnail: video?.thumbnail_url || '',
            uploader: tweet?.author?.name || tweet?.author?.screen_name || 'X',
            videoUrl: mp4Url,
          };
        }
      }
    } catch {
      // Fallback para vxtwitter / syndication
    }

    try {
      const vxRes = await fetch(`https://api.vxtwitter.com/Twitter/status/${tweetId}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; YesodeMediaEngine/1.0)',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (vxRes.ok) {
        const vxData = await vxRes.json();
        const mediaExtended: any[] = (vxData?.media_extended || []).filter(
          (m: any) => m.type === 'video' || m.type === 'gif'
        );
        const pickedIndex =
          videoIndex !== null && videoIndex >= 0 && videoIndex < mediaExtended.length
            ? videoIndex
            : 0;
        const mediaItem = mediaExtended[pickedIndex] || mediaExtended[0];
        const directUrl =
          mediaItem?.url && !/\.m3u8(\?|$)/i.test(mediaItem.url)
            ? mediaItem.url
            : (vxData?.mediaURLs || []).find(
                (u: string) => typeof u === 'string' && /\.mp4(\?|$)/i.test(u)
              );

        if (directUrl) {
          return {
            title:
              (vxData?.text ? vxData.text.slice(0, 60).trim() : '') ||
              `x-video-${tweetId}`,
            duration: Math.round((mediaItem?.duration_millis || 0) / 1000),
            thumbnail: mediaItem?.thumbnail_url || '',
            uploader: vxData?.user_name || vxData?.user_screen_name || 'X',
            videoUrl: directUrl,
          };
        }
      }
    } catch {
      // Fallback para Syndication
    }

    const token = ((Number(tweetId) / 1e15) * Math.PI)
      .toString(36)
      .replace(/(0+|\.)/g, '');
    const synRes = await fetch(
      `https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=${token}`,
      {
        headers: { 'User-Agent': DEFAULT_BROWSER_UA },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }
    );

    if (synRes.ok) {
      const synData = await synRes.json();
      const detailsList: any[] = synData?.mediaDetails || [];
      const pickedIndex =
        videoIndex !== null && videoIndex >= 0 && videoIndex < detailsList.length
          ? videoIndex
          : 0;
      const mediaDetails = detailsList[pickedIndex] || detailsList[0];
      const mp4Url = this.pickBestMp4VariantUrl(mediaDetails?.video_info?.variants);

      if (mp4Url) {
        return {
          title:
            (synData?.text ? synData.text.slice(0, 60).trim() : '') ||
            `x-video-${tweetId}`,
          duration: Math.round(
            (mediaDetails?.video_info?.duration_millis || 0) / 1000
          ),
          thumbnail: mediaDetails?.media_url_https || '',
          uploader: synData?.user?.name || 'X',
          videoUrl: mp4Url,
        };
      }
    }

    throw new Error('Unable to locate a public MP4 video in this X/Twitter post.');
  }

  private static async resolveSocialMirror(
    mirrorUrl: string,
    fallbackTitle: string,
    defaultUploader: string
  ): Promise<{
    title: string;
    thumbnail: string;
    uploader: string;
    videoUrl: string;
    contentLength?: number;
  }> {
    const res = await fetch(mirrorUrl, {
      headers: { 'User-Agent': DISCORD_CRAWLER_UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`HTTP ${res.status} em ${mirrorUrl}`);
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.startsWith('video/') || contentType.includes('application/octet-stream')) {
      const rawLen = res.headers.get('content-length');
      const parsedLen = rawLen ? Number(rawLen) : NaN;
      const finalUrl = assertSafeExternalUrl(res.url || mirrorUrl);
      await res.body?.cancel().catch(() => {});
      return {
        title: fallbackTitle,
        thumbnail: '',
        uploader: defaultUploader,
        videoUrl: finalUrl,
        contentLength: Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined,
      };
    }

    const html = await res.text();
    const rawVideoUrl =
      extractMetaTag(html, 'og:video:secure_url') ||
      extractMetaTag(html, 'og:video') ||
      extractMetaTag(html, 'twitter:player:stream');

    if (!rawVideoUrl) {
      throw new Error(`Missing og:video stream in ${mirrorUrl}`);
    }

    const videoUrl = assertSafeExternalUrl(resolveAbsoluteUrl(rawVideoUrl, res.url || mirrorUrl));

    const ogTitle =
      extractMetaTag(html, 'og:title') ||
      extractMetaTag(html, 'twitter:title') ||
      decodeHtmlEntities(html.match(/<title>([^<]+)<\/title>/i)?.[1] || '');
    const ogDesc = extractMetaTag(html, 'og:description');
    const title = ogTitle || (ogDesc ? ogDesc.slice(0, 70) : '') || fallbackTitle;
    const rawThumb = extractMetaTag(html, 'og:image');

    return {
      title,
      thumbnail: rawThumb ? resolveAbsoluteUrl(rawThumb, res.url || mirrorUrl) : '',
      uploader: ogTitle || defaultUploader,
      videoUrl,
    };
  }

  private static async fetchInstagramMedia(targetUrl: string): Promise<{
    title: string;
    thumbnail: string;
    uploader: string;
    videoUrl: string;
    contentLength?: number;
  }> {
    const target = MediaSourceUrl.extractInstagramTarget(targetUrl);
    if (!target) {
      throw new Error('Invalid Instagram link. Provide a Reel, Post (/p/), or IGTV URL.');
    }

    const fallbackTitle = `instagram-${target.kind}-${target.shortcode}`;
    const mirrors = [
      `https://vxinstagram.com/${target.kind}/${target.shortcode}/`,
      `https://kkinstagram.com/${target.kind}/${target.shortcode}/`,
      `https://ddinstagram.com/${target.kind}/${target.shortcode}/`,
    ];

    const errors: string[] = [];
    for (const mirror of mirrors) {
      try {
        return await this.resolveSocialMirror(mirror, fallbackTitle, 'Instagram');
      } catch (err: any) {
        errors.push(err?.message || mirror);
      }
    }

    throw new Error(
      `Unable to extract public video from this Instagram link (${errors[0] || 'no response'}). Verify that the profile is public.`
    );
  }

  public static extractFacebookVideoUrlFromHtml(html: string): string | null {
    const cleanEscapes = (raw: string): string =>
      raw
        .replace(/\\u0025/gi, '%')
        .replace(/\\u0026/gi, '&')
        .replace(/\\u002F/gi, '/')
        .replace(/\\\//g, '/')
        .replace(/&amp;/g, '&');

    const patterns = [
      /"browser_native_hd_url"\s*:\s*"([^"]+)"/,
      /"browser_native_sd_url"\s*:\s*"([^"]+)"/,
      /"playable_url_quality_hd"\s*:\s*"([^"]+)"/,
      /"playable_url"\s*:\s*"([^"]+)"/,
      /"hd_src_no_ratelimit"\s*:\s*"([^"]+)"/,
      /"hd_src"\s*:\s*"([^"]+)"/,
      /"sd_src_no_ratelimit"\s*:\s*"([^"]+)"/,
      /"sd_src"\s*:\s*"([^"]+)"/,
      /<meta\s+property=["']og:video(?::secure_url|:url)?["']\s+content=["']([^"']+)["']/i,
      /<meta\s+content=["']([^"']+)["']\s+property=["']og:video(?::secure_url|:url)?["']/i,
    ];

    for (const re of patterns) {
      const m = html.match(re);
      if (m?.[1]) {
        const candidate = cleanEscapes(m[1]);
        if (candidate.startsWith('http')) {
          return candidate;
        }
      }
    }

    const directFbcdn = html.match(/https?:\/\/video[^"'\s\\<>]*\.fbcdn\.net\/[^"'\s\\<>]+/i);
    if (directFbcdn?.[0]) {
      return cleanEscapes(directFbcdn[0]);
    }

    return null;
  }

  private static async fetchFacebookMedia(targetUrl: string): Promise<{
    title: string;
    thumbnail: string;
    uploader: string;
    videoUrl: string;
    contentLength?: number;
  }> {
    const fbTarget = MediaSourceUrl.extractFacebookTarget(targetUrl);
    if (fbTarget?.kind === 'story') {
      throw new Error(
        'FB_STORY_AUTH_REQUIRED: Facebook Stories are private/ephemeral and require authentication.'
      );
    }

    const candidates: string[] = [targetUrl];
    try {
      const parsed = new URL(targetUrl);
      if (!parsed.hostname.startsWith('mbasic.')) {
        const mbasic = new URL(targetUrl);
        mbasic.hostname = 'mbasic.facebook.com';
        candidates.push(mbasic.toString());
      }
    } catch {
      // ignore invalid
    }

    for (const candidateUrl of candidates) {
      try {
        const res = await fetch(candidateUrl, {
          headers: {
            'User-Agent': DEFAULT_BROWSER_UA,
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9,pt-BR;q=0.8',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) continue;
        const html = await res.text();
        const videoUrl = this.extractFacebookVideoUrlFromHtml(html);
        if (videoUrl) {
          const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
          const ogImageMatch = html.match(
            /<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i
          );
          return {
            title: titleMatch?.[1]?.trim() || 'facebook-video',
            thumbnail: ogImageMatch?.[1]?.replace(/&amp;/g, '&') || '',
            uploader: 'Facebook',
            videoUrl,
          };
        }
      } catch {
        continue;
      }
    }

    return this.resolveSocialMirror(targetUrl, 'facebook-video', 'Facebook');
  }

  private static async fetchGenericOpenGraphVideo(targetUrl: string): Promise<{
    title: string;
    thumbnail: string;
    uploader: string;
    videoUrl: string;
    contentLength?: number;
  }> {
    return this.resolveSocialMirror(targetUrl, 'social-video', 'Social Media');
  }

  public static async getInfo(targetUrl: string): Promise<ServerlessMediaInfo> {
    const ytId = MediaSourceUrl.extractYouTubeId(targetUrl);
    if (ytId) {
      try {
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytId}`)}&format=json`,
          { signal: AbortSignal.timeout(8000) }
        );
        if (oembedRes.ok) {
          const oembed = await oembedRes.json();
          return {
            title: oembed.title || `youtube-${ytId}`,
            duration: 0,
            thumbnail: oembed.thumbnail_url || `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
            uploader: oembed.author_name || 'YouTube',
          };
        }
      } catch {
        // Fallback to full player below
      }

      const { playerData } = await this.fetchYouTubePlayer(ytId);
      const details = playerData?.videoDetails || {};
      const thumbs = details?.thumbnail?.thumbnails || [];
      return {
        title: details.title || `youtube-${ytId}`,
        duration: Number(details.lengthSeconds || 0),
        thumbnail: thumbs[thumbs.length - 1]?.url || '',
        uploader: details.author || 'YouTube',
      };
    }

    const tweetId = MediaSourceUrl.extractTweetId(targetUrl);
    if (tweetId) {
      const videoIndex = MediaSourceUrl.extractTweetVideoIndex(targetUrl);
      const info = await this.fetchTwitterMedia(tweetId, videoIndex);
      return {
        title: info.title,
        duration: info.duration,
        thumbnail: info.thumbnail,
        uploader: info.uploader,
      };
    }

    const igTarget = MediaSourceUrl.extractInstagramTarget(targetUrl);
    if (igTarget) {
      const info = await this.fetchInstagramMedia(targetUrl);
      return {
        title: info.title,
        duration: 0,
        thumbnail: info.thumbnail,
        uploader: info.uploader,
      };
    }

    const fbTarget = MediaSourceUrl.extractFacebookTarget(targetUrl);
    if (fbTarget) {
      const info = await this.fetchFacebookMedia(targetUrl);
      return {
        title: info.title,
        duration: 0,
        thumbnail: info.thumbnail,
        uploader: info.uploader,
      };
    }

    const og = await this.fetchGenericOpenGraphVideo(targetUrl);
    return {
      title: og.title,
      duration: 0,
      thumbnail: og.thumbnail,
      uploader: og.uploader,
    };
  }

  public static async resolveStream(
    targetUrl: string,
    format: DownloadFormat,
    _profile: DownloadProfile = 'compatibility'
  ): Promise<ResolvedMediaStream> {
    // 1. YouTube
    const ytId = MediaSourceUrl.extractYouTubeId(targetUrl);
    if (ytId) {
      try {
        const { playerData, userAgent } = await this.fetchYouTubePlayer(ytId);
        const title = playerData?.videoDetails?.title || `youtube-${ytId}`;
        const muxedFormats: any[] = playerData?.streamingData?.formats || [];
        const adaptiveFormats: any[] = playerData?.streamingData?.adaptiveFormats || [];

        let targetStream: any = null;
        let useRangeParam = false;
        let contentType = 'video/mp4';
        let extension = 'mp4';

        if (format === 'audio_only') {
          targetStream =
            adaptiveFormats.find(
              (f) => f.itag === 140 || (f.mimeType && f.mimeType.includes('audio/mp4'))
            ) ||
            adaptiveFormats.find((f) => f.mimeType && f.mimeType.includes('audio/'));
          useRangeParam = !!targetStream?.contentLength;
          contentType = 'audio/mp4';
          extension = 'm4a';
        } else if (format === 'video_only') {
          const avcStreams = adaptiveFormats
            .filter((f) => f.mimeType && f.mimeType.includes('video/mp4') && f.mimeType.includes('avc1'))
            .sort((a, b) => (b.height || 0) - (a.height || 0));
          targetStream = avcStreams[0] || muxedFormats.find((f) => f.itag === 18) || muxedFormats[0];
          useRangeParam = !!targetStream?.contentLength;
        } else {
          targetStream =
            muxedFormats.find((f) => f.itag === 18) ||
            muxedFormats.find((f) => f.mimeType && f.mimeType.includes('video/mp4')) ||
            muxedFormats[0];
          useRangeParam = false;
        }

        if (targetStream?.url) {
          const downloadUrl =
            useRangeParam && targetStream.contentLength
              ? `${targetStream.url}&range=0-${targetStream.contentLength}`
              : targetStream.url;

          const parsedLen = targetStream.contentLength ? Number(targetStream.contentLength) : undefined;
          return {
            streamUrl: downloadUrl,
            title,
            contentType,
            extension,
            contentLength: Number.isFinite(parsedLen) && parsedLen! > 0 ? parsedLen : undefined,
            requestHeaders: { 'User-Agent': userAgent },
            browserDirectSafe: false,
          };
        }
      } catch {
        // Fallback Piped abaixo
      }

      const piped = await this.resolveYouTubePipedStream(ytId, format);
      if (piped) return piped;
      throw new Error('No compatible stream format found for this YouTube video.');
    }

    // 2. X / Twitter
    const tweetId = MediaSourceUrl.extractTweetId(targetUrl);
    if (tweetId) {
      const videoIndex = MediaSourceUrl.extractTweetVideoIndex(targetUrl);
      const info = await this.fetchTwitterMedia(tweetId, videoIndex);
      const headers = { 'User-Agent': DEFAULT_BROWSER_UA };
      const probe = await this.probeStreamHeaders(info.videoUrl, headers);
      return {
        streamUrl: probe.finalUrl || info.videoUrl,
        title: info.title,
        contentType: 'video/mp4',
        extension: 'mp4',
        contentLength: probe.contentLength,
        requestHeaders: headers,
        browserDirectSafe: true,
      };
    }

    // 3. Instagram
    const igTarget = MediaSourceUrl.extractInstagramTarget(targetUrl);
    if (igTarget) {
      const info = await this.fetchInstagramMedia(targetUrl);
      const headers = { 'User-Agent': DEFAULT_BROWSER_UA };
      const probe = await this.probeStreamHeaders(info.videoUrl, headers);

      return {
        streamUrl: probe.finalUrl || info.videoUrl,
        title: info.title,
        contentType: 'video/mp4',
        extension: 'mp4',
        contentLength: info.contentLength || probe.contentLength,
        requestHeaders: headers,
        browserDirectSafe: true,
      };
    }

    // 4. Facebook
    const fbTarget = MediaSourceUrl.extractFacebookTarget(targetUrl);
    if (fbTarget) {
      const info = await this.fetchFacebookMedia(targetUrl);
      const headers = { 'User-Agent': DEFAULT_BROWSER_UA };
      const probe = await this.probeStreamHeaders(info.videoUrl, headers);

      return {
        streamUrl: probe.finalUrl || info.videoUrl,
        title: info.title,
        contentType: 'video/mp4',
        extension: 'mp4',
        contentLength: info.contentLength || probe.contentLength,
        requestHeaders: headers,
        browserDirectSafe: true,
      };
    }

    // 5. Generic fallback
    const og = await this.fetchGenericOpenGraphVideo(targetUrl);
    const headers = { 'User-Agent': DEFAULT_BROWSER_UA };
    const probe = await this.probeStreamHeaders(og.videoUrl, headers);

    return {
      streamUrl: probe.finalUrl || og.videoUrl,
      title: og.title,
      contentType: 'video/mp4',
      extension: 'mp4',
      contentLength: og.contentLength || probe.contentLength,
      requestHeaders: headers,
      browserDirectSafe: true,
    };
  }

  public static async fetchBufferWithLimit(
    resolved: ResolvedMediaStream,
    maxBytes?: number
  ): Promise<{ buffer?: Buffer; exceededLimit: boolean }> {
    if (maxBytes && resolved.contentLength && resolved.contentLength > maxBytes) {
      return { exceededLimit: true };
    }

    const connectController = new AbortController();
    const connectTimer = setTimeout(() => connectController.abort(), 15000);
    let streamRes: Response;
    try {
      assertSafeExternalUrl(resolved.streamUrl);
      streamRes = await fetch(resolved.streamUrl, {
        headers: resolved.requestHeaders,
        redirect: 'follow',
        signal: connectController.signal,
      });
      if (streamRes.url) {
        assertSafeExternalUrl(streamRes.url);
      }
    } finally {
      clearTimeout(connectTimer);
    }

    if (!streamRes.ok) {
      await streamRes.body?.cancel().catch(() => {});
      throw new Error(`Failed to download media file (HTTP ${streamRes.status}).`);
    }

    const ct = (streamRes.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) {
      await streamRes.body?.cancel().catch(() => {});
      throw new Error('The provider returned an HTML page instead of a valid media stream.');
    }

    const headerLen = Number(streamRes.headers.get('content-length') || 0);
    if (maxBytes && headerLen > maxBytes) {
      await streamRes.body?.cancel().catch(() => {});
      return { exceededLimit: true };
    }

    if (!streamRes.body) {
      const buffer = Buffer.from(await streamRes.arrayBuffer());
      if (maxBytes && buffer.length > maxBytes) {
        return { exceededLimit: true };
      }
      if (buffer.length < 500) {
        throw new Error('Returned media stream is empty or incomplete.');
      }
      return { buffer, exceededLimit: false };
    }

    const reader = streamRes.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (maxBytes && total > maxBytes) {
          await reader.cancel().catch(() => {});
          return { exceededLimit: true };
        }
        chunks.push(value);
      }
    }

    const buffer = Buffer.concat(chunks);
    if (buffer.length < 500) {
      throw new Error('Returned media stream is empty or incomplete.');
    }

    return { buffer, exceededLimit: false };
  }

  public static async downloadBuffer(
    targetUrl: string,
    format: DownloadFormat,
    profile: DownloadProfile = 'compatibility'
  ): Promise<ServerlessDownloadResult> {
    const resolved = await this.resolveStream(targetUrl, format, profile);
    const { buffer } = await this.fetchBufferWithLimit(resolved);

    if (!buffer) {
      throw new Error('Failed to transfer media buffer.');
    }

    return {
      buffer,
      title: resolved.title,
      contentType: resolved.contentType,
      extension: resolved.extension,
    };
  }
}
