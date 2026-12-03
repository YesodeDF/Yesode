import express from 'express';
import cors from 'cors';
import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { Lead } from './src/modules/leads/domain/Lead.ts';
import { DomainError } from './src/modules/leads/domain/LeadErrors.ts';
import { InMemoryRateLimiter } from './src/modules/security/infrastructure/InMemoryRateLimiter.ts';
import { BotTrapValidator } from './src/modules/security/domain/BotTrapValidator.ts';
import { HtmlSanitizer } from './src/modules/security/infrastructure/HtmlSanitizer.ts';
import { AdminAuthGuard } from './src/modules/security/infrastructure/AdminAuthGuard.ts';
import { getObservatoryRuntime } from './src/modules/observatory/application/ObservatoryContainer.ts';
import { SecurityError, RateLimitExceededError, UnauthorizedError } from './src/modules/security/domain/SecurityErrors.ts';
import {
  MediaCompatibilityProfile,
  type DownloadFormat,
  type DownloadProfile,
} from './src/modules/free-tools/media-downloader/domain/value-objects/MediaCompatibilityProfile.ts';
import { MediaSourceUrl } from './src/modules/free-tools/media-downloader/domain/value-objects/MediaSourceUrl.ts';
import { YtDlpExtractorService } from './src/modules/free-tools/media-downloader/infrastructure/YtDlpExtractorService.ts';
import { ServerlessMediaExtractor } from './src/modules/free-tools/media-downloader/infrastructure/ServerlessMediaExtractor.ts';
import fs from 'fs';
import { Readable } from 'stream';
import healthHandler from './src/modules/observatory/infrastructure/http/healthHandler.ts';
import observatoryCollectHandler from './src/modules/observatory/infrastructure/http/collectHandler.ts';
import observatoryEventsHandler from './src/modules/observatory/infrastructure/http/eventsHandler.ts';
import observatoryOpsHandler from './src/modules/observatory/infrastructure/http/opsHandler.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT || 3001;
const rateLimiter = InMemoryRateLimiter.getInstance();

app.use(cors({
  origin: [
    'https://yesode.com',
    'https://yesode.com.br',
    'https://labs.yesode.com',
    'https://console.yesode.com',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://labs.localhost:5173',
    'http://console.localhost:5173',
    'http://localhost:3000',
    'http://localhost:3001',
  ],
  credentials: true
}));
app.use(express.json());
app.use(express.text({ type: 'text/plain', limit: '16kb' }));

// Endpoint /api/leads com validação via Domínio Rico + Anti-Bot + Rate Limiting
app.post('/api/leads', async (req, res) => {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';

  try {
    // 1. Rate Limiting por IP
    rateLimiter.check(clientIp, 'leads_submit_burst', 3, 60);
    rateLimiter.check(clientIp, 'leads_submit_hourly', 10, 3600);

    // 2. Anti-Bot Honeypot + Time-Trap
    const honeypot = req.body?.website_url || req.body?.honeypot;
    const clientTimestamp = parseInt(req.headers['x-client-timestamp'] as string || '0', 10);
    const submitTimeDeltaMs = clientTimestamp > 0 ? (Date.now() - clientTimestamp) : undefined;
    BotTrapValidator.validate({ honeypot, submitTimeDeltaMs });

    let lead: Lead;
    try {
      lead = Lead.create(req.body);
    } catch (err: any) {
      if (err instanceof DomainError) {
        return res.status(400).json({ success: false, message: err.message });
      }
      return res.status(400).json({ success: false, message: 'Invalid lead payload.' });
    }

    const safeName = HtmlSanitizer.escape(lead.name);
    const safeCompany = HtmlSanitizer.escape(lead.company);
    const safeEmail = HtmlSanitizer.escape(lead.email.value);
    const attrRaw = req.body?.attribution;
    const safeAttribution =
      attrRaw && typeof attrRaw === 'object' && typeof attrRaw.source === 'string'
        ? `${HtmlSanitizer.escape(String(attrRaw.source).slice(0, 60))} · ${HtmlSanitizer.escape(String(attrRaw.campaign || 'footer').slice(0, 60))}`
        : null;
    const timestamp = new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' });
    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      return res.status(503).json({ success: false, message: 'RESEND_API_KEY is not configured on the server.' });
    }
    const resend = new Resend(resendApiKey);

    await Promise.all([
      resend.emails.send({
        from: 'Gateway Yesode <leads@yesode.com.br>',
        to: ['filipe@yesode.com.br', 'davi@yesode.com.br'],
        subject: `[YESODE B2B] Novo Lead High-Ticket: ${safeCompany}`,
        html: `
          <div style="font-family: monospace; font-size: 14px; max-width: 600px;">
            <strong style="color: #C4A962;">[ Novo Lead Detectado ]</strong><br/><br/>
            Nome:&emsp;&emsp;${safeName}<br/>
            E-mail:&emsp;${safeEmail}<br/>
            Empresa:&emsp;${safeCompany}<br/>
            ${safeAttribution ? `Origem:&emsp;&emsp;Powered by Yesode (${safeAttribution})<br/>` : ''}
            Time:&emsp;&emsp;${timestamp}<br/><br/>
            <em>Via API Gateway Protegido</em>
          </div>
        `
      }),
      resend.emails.send({
        from: 'Yesode Engineering <hello@yesode.com.br>',
        to: lead.email.value,
        subject: 'Mapeando sua arquitetura corporativa',
        text: `Olá ${lead.name},\n\nRecebemos sua solicitação de consultoria estratégica para a ${lead.company}.\n\nUm de nossos engenheiros fundadores está analisando seu contexto atual. Em breve, entraremos em contato direto para propormos a arquitetura do seu próximo passo.\n\nAtenciosamente,\n\nEquipe Yesode\nyesode.com.br`
      })
    ]);

    return res.status(200).json({ success: true, message: 'Lead routing completed.' });

  } catch (error: any) {
    if (error instanceof RateLimitExceededError) {
      res.setHeader('Retry-After', error.retryAfterSeconds);
      return res.status(429).json({ success: false, message: error.message, retryAfter: error.retryAfterSeconds });
    }
    if (error instanceof SecurityError) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error('API /leads Gateway Exception:', error.message);
    return res.status(500).json({ success: false, message: 'Service temporarily unavailable.' });
  }
});

// /api/send-invite endpoint with admin authentication and rate limiting
app.post('/api/send-invite', async (req, res) => {
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';

  try {
    const runtime = getObservatoryRuntime();
    await runtime.ensureSchemaReady();
    await AdminAuthGuard.verifyAdminRequest(req, runtime.storage, runtime.buffer);
    rateLimiter.check(clientIp, 'invite_send_burst', 5, 60);

    const { to, cc, subject, html } = req.body;

    if (!to || !subject || !html) {
      return res.status(400).json({ error: 'Missing required fields: to, subject, html.' });
    }

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
      logger: false,
      debug: false
    });

    const mailOptions = {
      from: `"Yesod" <${process.env.GMAIL_USER}>`,
      to,
      cc,
      subject,
      html,
    };

    await transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'Email sent successfully.' });
  } catch (error: any) {
    if (error instanceof UnauthorizedError) {
      return res.status(401).json({ error: error.message });
    }
    if (error instanceof RateLimitExceededError) {
      res.setHeader('Retry-After', error.retryAfterSeconds);
      return res.status(429).json({ error: error.message });
    }
    if (error instanceof SecurityError) {
      return res.status(403).json({ error: error.message });
    }
    console.error('Error sending email:', error);
    return res.status(500).json({ error: 'Failed to send email.' });
  }
});

// /api/tools/media-info endpoint for instant metadata
app.get('/api/tools/media-info', async (req, res) => {
  const targetUrl = req.query.url as string;
  if (!targetUrl) {
    return res.status(400).json({ error: 'Query parameter url is required.' });
  }

  try {
    const mediaSource = MediaSourceUrl.create(targetUrl);
    const shouldUseLocalYtDlp =
      mediaSource.platform !== 'instagram' || Boolean(process.env.YTDLP_COOKIES_FILE);

    if (shouldUseLocalYtDlp) {
      try {
        const info = await YtDlpExtractorService.getInfo(mediaSource.url);
        return res.status(200).json(info);
      } catch {
        // Fallback to native Node.js extractor
      }
    }
    const fallbackInfo = await ServerlessMediaExtractor.getInfo(mediaSource.url);
    return res.status(200).json(fallbackInfo);
  } catch (error: any) {
    return res.status(400).json({ error: error.message || 'Failed to fetch media info.' });
  }
});

// /api/tools/media-download endpoint for MP4/MP3/GIF download
app.get('/api/tools/media-download', async (req, res) => {
  const targetUrl = req.query.url as string;
  const rawFormat = (req.query.format as string) || 'video_muxed';
  const format: DownloadFormat = rawFormat === 'audio' ? 'audio_only' : rawFormat === 'gif' ? 'gif' : rawFormat === 'video' ? 'video_muxed' : (rawFormat as DownloadFormat);
  const profile = ((req.query.profile as string) || 'compatibility') as DownloadProfile;

  if (!targetUrl) {
    return res.status(400).json({ error: 'Query parameter url is required.' });
  }

  try {
    const mediaSource = MediaSourceUrl.create(targetUrl);
    const spec = MediaCompatibilityProfile.getSpec(format, profile);
    const shouldUseLocalYtDlp =
      mediaSource.platform !== 'instagram' || Boolean(process.env.YTDLP_COOKIES_FILE);

    if (shouldUseLocalYtDlp) {
      try {
        // Executa o download real via yt-dlp + ffmpeg quando disponível localmente
        const downloadResult = await YtDlpExtractorService.download(mediaSource.url, format, profile);

        const safeTitle = (downloadResult.title || 'video')
          .replace(/[^a-zA-Z0-9_\-]/g, '_')
          .substring(0, 50);
        const finalFilename = `${safeTitle}.${spec.container}`;
        const contentType = spec.container === 'mp3' ? 'audio/mpeg' : spec.container === 'gif' ? 'image/gif' : spec.container === 'mkv' ? 'video/x-matroska' : 'video/mp4';

        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(finalFilename)}"; filename*=UTF-8''${encodeURIComponent(finalFilename)}`);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Content-Length', downloadResult.size.toString());
        res.setHeader('X-Media-Profile', profile);
        res.setHeader('X-Media-Video-Codec', spec.videoCodec);
        res.setHeader('X-Media-Audio-Codec', spec.audioCodec);

        const fileStream = fs.createReadStream(downloadResult.filepath);
        fileStream.pipe(res);

        fileStream.on('close', () => {
          fs.unlink(downloadResult.filepath, () => {});
        });

        fileStream.on('error', (err) => {
          console.error('Erro na transmissão do arquivo de mídia:', err);
          fs.unlink(downloadResult.filepath, () => {});
        });
        return;
      } catch {
        // Fallback para extrator Node.js nativo abaixo
      }
    }

    // Fallback 100% Node.js nativo com streaming direto (sem segurar arquivos grandes em RAM)
    const resolved = await ServerlessMediaExtractor.resolveStream(mediaSource.url, format, profile);
    const safeTitle = (resolved.title || 'video')
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .substring(0, 50);
    const finalFilename = `${safeTitle}.${resolved.extension}`;

    const connectController = new AbortController();
    const connectTimer = setTimeout(() => connectController.abort(), 15000);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(resolved.streamUrl, {
        headers: resolved.requestHeaders,
        redirect: 'follow',
        signal: connectController.signal,
      });
    } finally {
      clearTimeout(connectTimer);
    }

    if (!upstream.ok || !upstream.body) {
      const fallbackResult = await ServerlessMediaExtractor.downloadBuffer(mediaSource.url, format, profile);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(finalFilename)}"; filename*=UTF-8''${encodeURIComponent(finalFilename)}`);
      res.setHeader('Content-Type', fallbackResult.contentType);
      res.setHeader('Content-Length', fallbackResult.buffer.length.toString());
      res.setHeader('X-Media-Profile', profile);
      return res.status(200).send(fallbackResult.buffer);
    }

    const upstreamCt = (upstream.headers.get('content-type') || '').toLowerCase();
    if (upstreamCt.includes('text/html')) {
      await upstream.body.cancel().catch(() => {});
      throw new Error('The provider returned HTML instead of a video stream.');
    }

    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(finalFilename)}"; filename*=UTF-8''${encodeURIComponent(finalFilename)}`);
    res.setHeader('Content-Type', resolved.contentType);
    const len = upstream.headers.get('content-length') || (resolved.contentLength ? String(resolved.contentLength) : undefined);
    if (len) {
      res.setHeader('Content-Length', len);
    }
    res.setHeader('X-Media-Profile', profile);

    Readable.fromWeb(upstream.body as any).pipe(res);
    return;
  } catch (error: any) {
    console.error('Media download error:', error);
    return res.status(500).json({ error: error.message || 'Failed to process video download.' });
  }
});

app.all('/api/health', (req, res) => healthHandler(req as any, res as any));
app.all('/api/observatory/collect', (req, res) => observatoryCollectHandler(req as any, res as any));
app.all('/api/observatory/events', (req, res) => observatoryEventsHandler(req as any, res as any));
app.all('/api/observatory/cron', (req, res) => {
  (req.query as any).route = 'cron';
  return observatoryOpsHandler(req as any, res as any);
});
app.all('/api/observatory/admin', (req, res) => {
  (req.query as any).route = 'admin';
  return observatoryOpsHandler(req as any, res as any);
});

app.use(express.static(path.join(__dirname, 'dist')));
app.use((req, res, next) => {
    if (req.method === 'GET' && req.accepts('html')) {
        res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    } else {
        next();
    }
});

app.listen(port, () => {
  console.log(`Gateway & UI running at http://localhost:${port}`);
});
