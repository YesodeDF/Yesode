import fs from 'fs';
import { JSON_FORMATTER_CONTENT } from '../apps/labs/src/json-formatter/presentation/JsonFormatterContent.ts';
import { DEVELOPER_TOOLS_CONTENT, DEVELOPER_TOOL_SLUGS } from '../apps/labs/src/developer-tools/presentation/DeveloperToolsContent.ts';
import { PRODUCT_DISCOVERY, PRODUCT_SLUGS } from '../apps/labs/src/catalog/ProductDiscovery.ts';
import { LABS_PUBLIC_SLUGS, MEDIA_SEARCH_PAGES, MEDIA_SEARCH_SLUGS, getLabsPath, getLabsAlternates } from '../apps/labs/src/catalog/LabsPublicRoutes.ts';
import path from 'path';
import { spawn } from 'child_process';
import { chromium, type Browser } from '@playwright/test';
import { resolveMediaUrl } from '../packages/shared/src/media/mediaUrl.ts';
import {
  ALL_INSIGHT_SLUGS,
  ALL_SERVICE_SLUGS,
  BASE_URL,
  LEGAL_SLUGS,
  SUPPORTED_LANGS,
  getHomeAlternates,
  getInsightAlternates,
  getInsightFromPathname,
  getInsightPath,
  getLegalAlternates,
  getLegalPath,
  getLocaleCode,
  getServiceAlternates,
  getServiceFromPathname,
  getServicePath,
  getStrategicAlternates,
  getStrategicPath,
  getToolAlternates,
  getToolPath,
  type StrategicPage,
  type SupportedLang,
  type ToolTab,
} from '../packages/shared/src/i18n/SiteRoutes.ts';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const TARGET = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 'root';
const IS_SITE_TARGET = TARGET === 'site';
const IS_LABS_TARGET = TARGET === 'labs';
const PORT = IS_LABS_TARGET ? 4174 : 4173;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const LABS_BASE_URL = 'https://labs.yesode.com';
const APP_CWD = IS_SITE_TARGET
  ? path.resolve(ROOT_DIR, 'apps/site')
  : IS_LABS_TARGET
    ? path.resolve(ROOT_DIR, 'apps/labs')
    : ROOT_DIR;
const DIST_DIR = path.resolve(APP_CWD, 'dist');

function buildRoutesList(): string[] {
  const routes: string[] = [];
  if (IS_LABS_TARGET) {
    for (const lang of SUPPORTED_LANGS) {
      routes.push(...LABS_PUBLIC_SLUGS.map((slug) => getLabsPath(lang, slug)));
    }
    return routes;
  }
  const toolTabs: ToolTab[] = ['qr', 'media', 'sticker'];
  const strategicPages: StrategicPage[] = ['enterprise', 'business', 'cases', 'about'];

  for (const lang of SUPPORTED_LANGS) {
    routes.push(`/${lang}`);
    for (const page of strategicPages) {
      routes.push(getStrategicPath(lang, page));
    }
    for (const svc of ALL_SERVICE_SLUGS) {
      routes.push(getServicePath(lang, svc));
    }
    routes.push(getInsightPath(lang));
    for (const insight of ALL_INSIGHT_SLUGS) {
      routes.push(getInsightPath(lang, insight));
    }
    if (!IS_SITE_TARGET) {
      routes.push(getToolPath(lang));
      for (const tab of toolTabs) {
        routes.push(getToolPath(lang, tab));
      }
    }
    routes.push(getLegalPath(lang, 'privacy'));
    routes.push(getLegalPath(lang, 'terms'));
  }
  return routes;
}

async function waitForServer(url: string, timeoutMs = 20000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until preview server is ready
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms`);
}

async function launchAvailableBrowser(): Promise<Browser | null> {
  const attempts: Array<Parameters<typeof chromium.launch>[0]> = [
    { headless: true },
    { headless: true, channel: 'chrome' },
    { headless: true, channel: 'msedge' },
  ];

  for (const options of attempts) {
    try {
      return await chromium.launch(options);
    } catch {
      // Try next available browser binary
    }
  }
  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getFallbackMetaForRoute(route: string): {
  lang: SupportedLang;
  localeCode: string;
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  alternates: Array<{ hreflang: string; href: string }>;
  semanticSummary: string;
} {
  const parts = route.replace(/^\/+/, '').split('/');
  const lang = (['pt', 'en', 'es'].includes(parts[0]) ? parts[0] : 'pt') as SupportedLang;
  const localeCode = getLocaleCode(lang);
  const locale = JSON.parse(
    fs.readFileSync(path.resolve(ROOT_DIR, `packages/shared/src/i18n/locales/${lang}.json`), 'utf8')
  );

  const slug = parts[1] || '';

  if (IS_LABS_TARGET) {
    const suffix = slug ? `/${slug}` : '';
    const alternates = [
      { hreflang: 'pt-BR', href: `${LABS_BASE_URL}/pt${suffix}` },
      { hreflang: 'pt', href: `${LABS_BASE_URL}/pt${suffix}` },
      { hreflang: 'en', href: `${LABS_BASE_URL}/en${suffix}` },
      { hreflang: 'es', href: `${LABS_BASE_URL}/es${suffix}` },
      { hreflang: 'x-default', href: `${LABS_BASE_URL}/pt${suffix}` },
    ];
    const labsHomeMeta: Record<SupportedLang, { title: string; description: string }> = {
      pt: {
        title: 'Yesode Labs — Ferramentas Públicas e Demos',
        description: 'Utilitários gratuitos e demonstrações técnicas da Yesode: gerador de QR Code Pix, Media Downloader, Sticker Studio e Observatory Live Demo.',
      },
      en: {
        title: 'Yesode Labs — Free Tools & Interactive Demos',
        description: 'Public engineering utilities and interactive demos by Yesode: Pix QR Code generator, Media Downloader, Sticker Studio, and Observatory.',
      },
      es: {
        title: 'Yesode Labs — Herramientas Públicas y Demos',
        description: 'Utilidades públicas y demostraciones técnicas de Yesode: generador QR Pix, Media Downloader, Sticker Studio y Observatory Live Demo.',
      },
    };
    const observatoryMeta: Record<SupportedLang, { title: string; description: string }> = {
      pt: {
        title: 'Verificar status de site | Yesode Observatory',
        description: 'Verifique o status HTTP, tempo de resposta e HTTPS de uma URL pública. Explore também uma simulação de incidentes.',
      },
      en: {
        title: 'Website Status Checker | Yesode Observatory',
        description: 'Check HTTP status, response time and HTTPS for a public URL. Explore a separate interactive incident simulation.',
      },
      es: {
        title: 'Comprobar estado de sitio web | Yesode Observatory',
        description: 'Comprueba estado HTTP, tiempo de respuesta y HTTPS de una URL pública. Explora una simulación de incidentes separada.',
      },
    };
    const labsMeta: Record<string, { title: string; description: string; ogImage: string }> = {
      '': {
        title: labsHomeMeta[lang].title,
        description: labsHomeMeta[lang].description,
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
      },
      pix: {
        title: locale.tools.seo.qr_title,
        description: locale.tools.seo.qr_desc,
        ogImage: resolveMediaUrl('labs/og-qr.webp'),
      },
      media: {
        title: locale.tools.seo.media_title,
        description: locale.tools.seo.media_desc,
        ogImage: resolveMediaUrl('labs/og-media.webp'),
      },
      sticker: {
        title: locale.tools.seo.sticker_title,
        description: locale.tools.seo.sticker_desc,
        ogImage: resolveMediaUrl('labs/og-sticker.webp'),
      },
      observatory: {
        title: observatoryMeta[lang].title,
        description: observatoryMeta[lang].description,
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
      },
      idempotency: {
        title:
          lang === 'pt'
            ? 'Lab de Idempotência & Webhooks | Yesode Labs'
            : lang === 'en'
              ? 'Idempotency & Resilient Webhook Lab | Yesode Labs'
              : 'Lab de Idempotencia y Webhooks | Yesode Labs',
        description:
          lang === 'pt'
            ? 'Simulação interativa de webhooks duplicados, Idempotency-Key, retry com backoff exponencial e Dead-Letter Queue.'
            : lang === 'en'
              ? 'Interactive simulation of duplicate webhooks, Idempotency-Key, exponential backoff, and Dead-Letter Queue.'
              : 'Simulación interactiva de webhooks duplicados, Idempotency-Key, reintentos con backoff exponencial y DLQ.',
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
      },
      outbox: {
        title:
          lang === 'pt'
            ? 'Lab de Unit of Work & Outbox | Yesode Labs'
            : lang === 'en'
              ? 'Unit of Work & Transactional Outbox Lab | Yesode Labs'
              : 'Lab de Unit of Work y Outbox | Yesode Labs',
        description:
          lang === 'pt'
            ? 'Simulação interativa de consistência transacional: falha parcial sem Unit of Work vs. rollback atômico com Outbox Pattern.'
            : lang === 'en'
              ? 'Interactive simulation comparing partial failure without transactions against atomic Unit of Work + Outbox.'
              : 'Simulación interactiva de consistencia transaccional: falla parcial vs. rollback atómico con Outbox Pattern.',
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
      },
    };
    const mediaSearchSlug = MEDIA_SEARCH_SLUGS.find((item) => item === slug);
    if (mediaSearchSlug) {
      const copy = MEDIA_SEARCH_PAGES[mediaSearchSlug].content[lang];
      return {
        lang, localeCode, title: copy.title, description: copy.description,
        canonical: LABS_BASE_URL + getLabsPath(lang, mediaSearchSlug),
        ogImage: resolveMediaUrl('labs/og-media.webp'),
        alternates: getLabsAlternates(mediaSearchSlug),
        semanticSummary: `<h1>${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.description)}</p><p>${escapeHtml(copy.instructions)}</p><p>${escapeHtml(copy.limitations)}</p>`,
      };
    }
    const productSlug = PRODUCT_SLUGS.find((item) => item === slug);
    if (productSlug) {
      const copy = PRODUCT_DISCOVERY[productSlug][lang];
      return {
        lang, localeCode, title: copy.title, description: copy.description,
        canonical: LABS_BASE_URL + getLabsPath(lang, productSlug),
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
        alternates: getLabsAlternates(productSlug),
        semanticSummary: `<h1>${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.description)}</p><p>${escapeHtml(copy.detail)}</p><p>${escapeHtml(copy.availability)}</p>`,
      };
    }
    if (slug === 'json-formatter') {
      const copy = JSON_FORMATTER_CONTENT[lang];
      return {
        lang, localeCode, title: copy.title, description: copy.description,
        canonical: LABS_BASE_URL + getLabsPath(lang, slug),
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
        alternates: getLabsAlternates(slug),
        semanticSummary: `<h1>${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.description)}</p><p>${escapeHtml(copy.instructions)}</p><p>${escapeHtml(copy.limits)}</p>`,
      };
    }
    const devToolSlug = DEVELOPER_TOOL_SLUGS.find((item) => item === slug);
    if (devToolSlug) {
      const copy = DEVELOPER_TOOLS_CONTENT[devToolSlug][lang];
      return {
        lang, localeCode, title: copy.title, description: copy.description,
        canonical: LABS_BASE_URL + getLabsPath(lang, devToolSlug),
        ogImage: resolveMediaUrl('labs/og-cover.webp'),
        alternates: getLabsAlternates(devToolSlug),
        semanticSummary: `<h1>${escapeHtml(copy.heading)}</h1><p>${escapeHtml(copy.description)}</p><p>${escapeHtml(copy.instructions)}</p><p>${escapeHtml(copy.limits)}</p>`,
      };
    }
    const picked = labsMeta[slug] || labsMeta[''];
    return {
      lang,
      localeCode,
      title: picked.title,
      description: picked.description,
      canonical: `${LABS_BASE_URL}${route}`,
      ogImage: picked.ogImage,
      alternates,
      semanticSummary: `<h1>${escapeHtml(picked.title)}</h1><p>${escapeHtml(picked.description)}</p>`,
    };
  }

  if (slug === 'enterprise') {
    return {
      lang,
      localeCode,
      title: locale.enterprise_page.seo_title,
      description: locale.enterprise_page.seo_desc,
      canonical: `${BASE_URL}${getStrategicPath(lang, 'enterprise')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getStrategicAlternates('enterprise'),
      semanticSummary: `<h1>${escapeHtml(locale.enterprise_page.seo_title)}</h1><p>${escapeHtml(locale.enterprise_page.seo_desc)}</p>`,
    };
  }

  if (slug === 'business') {
    return {
      lang,
      localeCode,
      title: locale.business_page.seo_title,
      description: locale.business_page.seo_desc,
      canonical: `${BASE_URL}${getStrategicPath(lang, 'business')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getStrategicAlternates('business'),
      semanticSummary: `<h1>${escapeHtml(locale.business_page.seo_title)}</h1><p>${escapeHtml(locale.business_page.seo_desc)}</p>`,
    };
  }

  if (['cases', 'case-studies', 'casos-de-estudio'].includes(slug)) {
    return {
      lang,
      localeCode,
      title: locale.cases_page.seo_title,
      description: locale.cases_page.seo_desc,
      canonical: `${BASE_URL}${getStrategicPath(lang, 'cases')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getStrategicAlternates('cases'),
      semanticSummary: `<h1>${escapeHtml(locale.cases_page.seo_title)}</h1><p>${escapeHtml(locale.cases_page.seo_desc)}</p>`,
    };
  }

  if (['sobre', 'about', 'nosotros'].includes(slug)) {
    const aboutMeta: Record<SupportedLang, { title: string; desc: string }> = {
      pt: {
        title: 'Sobre a Yesode — Visão, Time e Propósito',
        desc: 'Conheça a visão da Yesode, a liderança de Filipe Nogueira e Davi Ribeiro e como estruturamos tecnologia para gerar previsibilidade ao negócio.',
      },
      en: {
        title: 'About Yesode — Vision, Team & Purpose',
        desc: "Meet Yesode's vision, leadership by Filipe Nogueira and Davi Ribeiro, and how we align technology with predictable business outcomes.",
      },
      es: {
        title: 'Sobre Yesode — Visión, Equipo y Propósito',
        desc: 'Conoce la visión de Yesode, el liderazgo de Filipe Nogueira y Davi Ribeiro y cómo alineamos tecnología con resultados previsibles de negocio.',
      },
    };
    const meta = aboutMeta[lang];
    return {
      lang,
      localeCode,
      title: meta.title,
      description: meta.desc,
      canonical: `${BASE_URL}${getStrategicPath(lang, 'about')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getStrategicAlternates('about'),
      semanticSummary: `<h1>${escapeHtml(meta.title)}</h1><p>${escapeHtml(meta.desc)}</p>`,
    };
  }

  const serviceSlug = getServiceFromPathname(route);
  if (serviceSlug) {
    const svcLocale = locale.service_pages[serviceSlug];
    return {
      lang,
      localeCode,
      title: svcLocale.seo_title,
      description: svcLocale.seo_desc,
      canonical: `${BASE_URL}${getServicePath(lang, serviceSlug)}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getServiceAlternates(serviceSlug),
      semanticSummary: `<h1>${escapeHtml(svcLocale.h1)}</h1><p>${escapeHtml(svcLocale.subtitle)}</p>`,
    };
  }

  if (slug === 'insights') {
    const insightSlug = getInsightFromPathname(route);
    if (insightSlug) {
      const article = locale.insights_page.articles[insightSlug];
      return {
        lang,
        localeCode,
        title: article.seo_title,
        description: article.seo_desc,
        canonical: `${BASE_URL}${getInsightPath(lang, insightSlug)}`,
        ogImage: resolveMediaUrl('site/og-cover.webp'),
        alternates: getInsightAlternates(insightSlug),
        semanticSummary: `<h1>${escapeHtml(article.h1)}</h1><p>${escapeHtml(article.subtitle)}</p>`,
      };
    }
    return {
      lang,
      localeCode,
      title: locale.insights_page.seo_title,
      description: locale.insights_page.seo_desc,
      canonical: `${BASE_URL}${getInsightPath(lang)}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getInsightAlternates(),
      semanticSummary: `<h1>${escapeHtml(locale.insights_page.h1)}</h1><p>${escapeHtml(locale.insights_page.subtitle)}</p>`,
    };
  }

  if (Object.values(LEGAL_SLUGS.privacy).includes(slug)) {
    const title = `${locale.privacy.title}${locale.privacy.title_highlight} | Yesode`;
    const description = locale.privacy.seo_desc || locale.privacy.intro;
    return {
      lang,
      localeCode,
      title,
      description,
      canonical: `${BASE_URL}${getLegalPath(lang, 'privacy')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getLegalAlternates('privacy'),
      semanticSummary: `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p>`,
    };
  }

  if (Object.values(LEGAL_SLUGS.terms).includes(slug)) {
    const title = `${locale.terms.title}${locale.terms.title_highlight} | Yesode`;
    const description = locale.terms.seo_desc || locale.terms.intro_1;
    return {
      lang,
      localeCode,
      title,
      description,
      canonical: `${BASE_URL}${getLegalPath(lang, 'terms')}`,
      ogImage: resolveMediaUrl('site/og-cover.webp'),
      alternates: getLegalAlternates('terms'),
      semanticSummary: `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p>`,
    };
  }

  const isTools = parts.length >= 2 && ['ferramentas', 'tools', 'herramientas'].includes(slug);
  if (isTools) {
    let tab: ToolTab = 'qr';
    if (
      route.includes('baixar-videos') ||
      route.includes('youtube-social-video-downloader') ||
      route.includes('descargar-videos')
    ) {
      tab = 'media';
    } else if (
      route.includes('criar-figurinha') ||
      route.includes('whatsapp-sticker-maker') ||
      route.includes('crear-stickers')
    ) {
      tab = 'sticker';
    }
    const isHub = parts.length === 2;
    const ogMap: Record<ToolTab, string> = {
      qr: resolveMediaUrl('labs/og-qr.webp'),
      media: resolveMediaUrl('labs/og-media.webp'),
      sticker: resolveMediaUrl('labs/og-sticker.webp'),
    };
    const steps = (locale.tools?.guides?.[tab]?.steps || [])
      .map((s: { name: string; text: string }) => `<li><strong>${escapeHtml(s.name)}</strong>: ${escapeHtml(s.text)}</li>`)
      .join('');
    const faqs = (locale.tools?.guides?.[tab]?.faqs || [])
      .map((f: { q: string; a: string }) => `<dt>${escapeHtml(f.q)}</dt><dd>${escapeHtml(f.a)}</dd>`)
      .join('');

    const toolPage = locale.tools.pages[tab];
    const hubSummary = [
      `<h1>${escapeHtml(locale.tools.hero_title_1)} ${escapeHtml(locale.tools.hero_title_2)}</h1>`,
      `<p>${escapeHtml(locale.tools.hero_desc)}</p>`,
      `<h2>${escapeHtml(locale.tools.hub_overview.catalog_title)}</h2>`,
      `<ul><li><h3>${escapeHtml(locale.tools.tabs.qr_name)}</h3><p>${escapeHtml(locale.tools.hub_overview.qr_card_desc)}</p></li>`,
      `<li><h3>${escapeHtml(locale.tools.tabs.media_name)}</h3><p>${escapeHtml(locale.tools.hub_overview.media_card_desc)}</p></li>`,
      `<li><h3>${escapeHtml(locale.tools.tabs.sticker_name)}</h3><p>${escapeHtml(locale.tools.hub_overview.sticker_card_desc)}</p></li></ul>`,
    ].join('');

    return {
      lang,
      localeCode,
      title: isHub ? locale.tools.seo.hub_title : locale.tools.seo[`${tab}_title`],
      description: isHub ? locale.tools.seo.hub_desc : locale.tools.seo[`${tab}_desc`],
      canonical: `${BASE_URL}${isHub ? getToolPath(lang) : getToolPath(lang, tab)}`,
      ogImage: isHub ? resolveMediaUrl('site/og-cover.webp') : ogMap[tab],
      alternates: isHub ? getToolAlternates() : getToolAlternates(tab),
      semanticSummary: isHub
        ? hubSummary
        : `<h1>${escapeHtml(toolPage.h1)}</h1><p>${escapeHtml(toolPage.subtitle)}</p><ol>${steps}</ol><dl>${faqs}</dl>`,
    };
  }

  return {
    lang,
    localeCode,
    title: locale.seo.title,
    description: locale.seo.description,
    canonical: `${BASE_URL}${route}`,
    ogImage: resolveMediaUrl('site/og-cover.webp'),
    alternates: getHomeAlternates(),
    semanticSummary: `<h1>${escapeHtml(locale.seo.title)}</h1><p>${escapeHtml(locale.seo.description)}</p>`,
  };
}

function writeStaticFallbackHtml(routes: string[]): void {
  const baseHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');

  for (const route of routes) {
    const meta = getFallbackMetaForRoute(route);
    const alternatesHtml = meta.alternates
      .map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`)
      .join('\n    ');

    const html = baseHtml
      .replace(/<html lang="[^"]*">/, `<html lang="${meta.lang}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
      .replace(/<meta name="title" content="[^"]*"\s*\/>/, `<meta name="title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/>\s*/g, '')
      .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${meta.canonical}" />\n    ${alternatesHtml}`)
      .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${meta.canonical}" />`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${meta.ogImage}" />`)
      .replace(/<meta property="og:locale" content="[^"]*"\s*\/>/, `<meta property="og:locale" content="${meta.localeCode}" />`)
      .replace(/<meta name="twitter:url" content="[^"]*"\s*\/>/, `<meta name="twitter:url" content="${meta.canonical}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta name="twitter:image" content="[^"]*"\s*\/>/, `<meta name="twitter:image" content="${meta.ogImage}" />`)
      .replace('<div id="root"></div>', `<div id="root"></div><noscript>${meta.semanticSummary}</noscript>`);

    const cleanRoute = route.replace(/^\/+/, '');
    const targetDir = path.join(DIST_DIR, cleanRoute);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
    console.log(`[prerender:meta] Saved ${route} -> dist/${cleanRoute}/index.html`);
  }
}

async function writeSsrHtml(routes: string[], ssrEntryPath: string): Promise<void> {
  const { pathToFileURL } = await import('url');
  const ssrMod = (await import(pathToFileURL(ssrEntryPath).href)) as {
    render: (url: string) => Promise<string>;
  };
  const baseHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');

  for (const route of routes) {
    const meta = getFallbackMetaForRoute(route);
    const alternatesHtml = meta.alternates
      .map((a) => `<link rel="alternate" hreflang="${a.hreflang}" href="${a.href}" />`)
      .join('\n    ');
    const appHtml = await ssrMod.render(route);

    const html = baseHtml
      .replace(/<html lang="[^"]*">/, `<html lang="${meta.lang}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
      .replace(/<meta name="title" content="[^"]*"\s*\/>/, `<meta name="title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/>/, `<meta name="description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<link rel="alternate" hreflang="[^"]*" href="[^"]*"\s*\/>\s*/g, '')
      .replace(/<link rel="canonical" href="[^"]*"\s*\/>/, `<link rel="canonical" href="${meta.canonical}" />\n    ${alternatesHtml}`)
      .replace(/<meta property="og:url" content="[^"]*"\s*\/>/, `<meta property="og:url" content="${meta.canonical}" />`)
      .replace(/<meta property="og:title" content="[^"]*"\s*\/>/, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/, `<meta property="og:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta property="og:image" content="[^"]*"\s*\/>/, `<meta property="og:image" content="${meta.ogImage}" />`)
      .replace(/<meta property="og:locale" content="[^"]*"\s*\/>/, `<meta property="og:locale" content="${meta.localeCode}" />`)
      .replace(/<meta name="twitter:url" content="[^"]*"\s*\/>/, `<meta name="twitter:url" content="${meta.canonical}" />`)
      .replace(/<meta name="twitter:title" content="[^"]*"\s*\/>/, `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/, `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`)
      .replace(/<meta name="twitter:image" content="[^"]*"\s*\/>/, `<meta name="twitter:image" content="${meta.ogImage}" />`)
      .replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);

    const cleanRoute = route.replace(/^\/+/, '');
    const targetDir = path.join(DIST_DIR, cleanRoute);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');
    console.log(`[prerender:ssr] Saved ${route} -> dist/${cleanRoute}/index.html`);
  }
}

async function run(): Promise<void> {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist directory does not exist. Run vite build first.');
  }

  const routes = buildRoutesList();
  const ssrEntryPath = path.resolve(APP_CWD, 'dist-ssr/entry-ssr.js');
  if (fs.existsSync(ssrEntryPath)) {
    await writeSsrHtml(routes, ssrEntryPath);
    return;
  }

  const browser =
    process.env.PRERENDER_FORCE_FALLBACK === '1' ? null : await launchAvailableBrowser();

  if (!browser) {
    console.warn('[prerender] No headless Chromium binary available in this environment. Applying static SEO metadata prerender fallback.');
    writeStaticFallbackHtml(routes);
    return;
  }

  const server = spawn(
    process.platform === 'win32' ? 'npx.cmd' : 'npx',
    ['vite', 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
    { stdio: 'ignore', shell: process.platform === 'win32', cwd: APP_CWD }
  );

  try {
    await waitForServer(ORIGIN);
    for (const route of routes) {
      const context = await browser.newContext();
      const page = await context.newPage();

      await page.goto(`${ORIGIN}${route}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('main#main', { timeout: 10000 });
      await page.waitForTimeout(350);

      const html = await page.content();
      const cleanRoute = route.replace(/^\/+/, '');
      const targetDir = path.join(DIST_DIR, cleanRoute);
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'index.html'), html, 'utf8');

      console.log(`[prerender:dom] Saved ${route} -> dist/${cleanRoute}/index.html`);
      await context.close();
    }
  } finally {
    await browser.close();
    server.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('[prerender] Failed:', err);
  process.exit(1);
});
