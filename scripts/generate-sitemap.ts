import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import {
  ALL_INSIGHT_SLUGS,
  ALL_SERVICE_SLUGS,
  BASE_URL,
  LEGAL_SLUGS,
  STRATEGIC_SLUGS,
  SUPPORTED_LANGS,
  getHomeAlternates,
  getInsightAlternates,
  getInsightPath,
  getLegalAlternates,
  getServiceAlternates,
  getServicePath,
  getStrategicAlternates,
  getStrategicPath,
  getToolAlternates,
  getToolPath,
  type AlternateLink,
  type StrategicPage,
  type ToolTab,
} from '../packages/shared/src/i18n/SiteRoutes.ts';

interface SitemapEntry {
  loc: string;
  alternates: AlternateLink[];
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}

const rootDir = path.resolve(import.meta.dirname, '..');
const targetArg = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 'root';
const isSiteTarget = targetArg === 'site';
const isLabsTarget = targetArg === 'labs';
const LABS_BASE_URL = 'https://labs.yesode.com';

const today = new Date().toISOString().slice(0, 10);
const entries: SitemapEntry[] = [];

if (isLabsTarget) {
  const labsSlugs = ['', 'pix', 'media', 'sticker', 'observatory'] as const;
  for (const slug of labsSlugs) {
    const suffix = slug ? `/${slug}` : '';
    const alternates: AlternateLink[] = [
      { hreflang: 'pt-BR', href: `${LABS_BASE_URL}/pt${suffix}` },
      { hreflang: 'pt', href: `${LABS_BASE_URL}/pt${suffix}` },
      { hreflang: 'en', href: `${LABS_BASE_URL}/en${suffix}` },
      { hreflang: 'es', href: `${LABS_BASE_URL}/es${suffix}` },
      { hreflang: 'x-default', href: `${LABS_BASE_URL}/pt${suffix}` },
    ];
    for (const lang of SUPPORTED_LANGS) {
      entries.push({
        loc: `${LABS_BASE_URL}/${lang}${suffix}`,
        alternates,
        changefreq: 'weekly',
        priority: slug === '' ? (lang === 'pt' ? '1.0' : '0.95') : '0.85',
      });
    }
  }
} else {
// 1. Homepages
for (const lang of SUPPORTED_LANGS) {
  entries.push({
    loc: `${BASE_URL}/${lang}`,
    alternates: getHomeAlternates(),
    changefreq: 'weekly',
    priority: lang === 'pt' ? '1.0' : '0.95',
  });
}

// 2. Strategic Commercial Journeys & Case Studies (Enterprise, Business, Cases)
const strategicPages: StrategicPage[] = ['enterprise', 'business', 'cases'];
for (const page of strategicPages) {
  for (const lang of SUPPORTED_LANGS) {
    entries.push({
      loc: `${BASE_URL}${getStrategicPath(lang, page)}`,
      alternates: getStrategicAlternates(page),
      changefreq: 'weekly',
      priority: page === 'cases' ? '0.9' : '0.95',
    });
  }
}

// 2b. Dedicated B2B Service Pages
for (const svc of ALL_SERVICE_SLUGS) {
  for (const lang of SUPPORTED_LANGS) {
    entries.push({
      loc: `${BASE_URL}${getServicePath(lang, svc)}`,
      alternates: getServiceAlternates(svc),
      changefreq: 'weekly',
      priority: '0.9',
    });
  }
}

// 2c. Technical Insights Hub & Articles
for (const lang of SUPPORTED_LANGS) {
  entries.push({
    loc: `${BASE_URL}${getInsightPath(lang)}`,
    alternates: getInsightAlternates(),
    changefreq: 'weekly',
    priority: '0.85',
  });
}
for (const insight of ALL_INSIGHT_SLUGS) {
  for (const lang of SUPPORTED_LANGS) {
    entries.push({
      loc: `${BASE_URL}${getInsightPath(lang, insight)}`,
      alternates: getInsightAlternates(insight),
      changefreq: 'monthly',
      priority: '0.8',
    });
  }
}

// 3. Free Tools Hub (root legacy build only; excluded from apps/site)
if (!isSiteTarget) {
  for (const lang of SUPPORTED_LANGS) {
    entries.push({
      loc: `${BASE_URL}${getToolPath(lang)}`,
      alternates: getToolAlternates(),
      changefreq: 'weekly',
      priority: '0.85',
    });
  }

  // 4. Individual Free Tools
  const toolTabs: ToolTab[] = ['qr', 'media', 'sticker'];
  for (const tab of toolTabs) {
    for (const lang of SUPPORTED_LANGS) {
      entries.push({
        loc: `${BASE_URL}${getToolPath(lang, tab)}`,
        alternates: getToolAlternates(tab),
        changefreq: 'weekly',
        priority: '0.85',
      });
    }
  }
}

// 5. Legal Pages
for (const type of ['privacy', 'terms'] as const) {
  for (const lang of SUPPORTED_LANGS) {
    entries.push({
      loc: `${BASE_URL}/${lang}/${LEGAL_SLUGS[type][lang]}`,
      alternates: getLegalAlternates(type),
      changefreq: 'monthly',
      priority: '0.3',
    });
  }
}
}

// Validate that STRATEGIC_SLUGS is referenced
void STRATEGIC_SLUGS;

function resolveGitLastmod(filePaths: string[]): string | null {
  try {
    const out = execSync(`git log -1 --format=%cs -- ${filePaths.join(' ')}`, {
      cwd: rootDir,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString('utf8')
      .trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

function getLastmodForUrl(loc: string): string | null {
  if (loc.includes('labs.yesode.com')) {
    return resolveGitLastmod(['apps/labs/src/catalog/LabsRoutes.tsx']);
  }
  if (loc.includes('/enterprise') || loc.includes('/business')) {
    return resolveGitLastmod(['apps/site/src/marketing/presentation/pages/Enterprise', 'apps/site/src/marketing/presentation/pages/Business']);
  }
  if (loc.includes('/cases') || loc.includes('/case-studies') || loc.includes('/casos-de-estudio')) {
    return resolveGitLastmod(['apps/site/src/marketing/presentation/pages/Cases']);
  }
  if (loc.includes('/servicos/') || loc.includes('/services/') || loc.includes('/servicios/')) {
    return resolveGitLastmod(['apps/site/src/marketing/presentation/pages/Services']);
  }
  if (loc.includes('/insights')) {
    return resolveGitLastmod(['apps/site/src/marketing/presentation/pages/Insights']);
  }
  if (loc.includes('privacidade') || loc.includes('privacy') || loc.includes('privacidad') || loc.includes('termos') || loc.includes('terms') || loc.includes('terminos')) {
    return resolveGitLastmod(['apps/site/src/marketing/presentation/pages/Legal']);
  }
  return resolveGitLastmod(['apps/site/src/marketing/presentation/components/Hero', 'packages/shared/src/i18n/locales/pt.json']);
}

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...entries.map((entry) => {
    const links = entry.alternates
      .map(
        (alt) =>
          `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${alt.href}"/>`
      )
      .join('\n');
    const lastmod = getLastmodForUrl(entry.loc);
    const lines = [
      '  <url>',
      `    <loc>${entry.loc}</loc>`,
      ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
      links,
      '  </url>',
    ];
    return lines.join('\n');
  }),
  '</urlset>',
  '',
].join('\n');

const outPath = isSiteTarget
  ? path.resolve(rootDir, 'apps/site/public/sitemap.xml')
  : isLabsTarget
    ? path.resolve(rootDir, 'apps/labs/public/sitemap.xml')
    : path.resolve(rootDir, 'public/sitemap.xml');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, xml, 'utf8');
console.log(`[sitemap:${targetArg}] Generated ${entries.length} canonical URLs in ${path.relative(rootDir, outPath)}`);
