import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { BASE_URL } from '../src/modules/marketing/domain/SiteRoutes.ts';

interface SitemapEntry {
  loc: string;
  alternates: Array<{ hreflang: string; href: string }>;
}

function parseSitemap(xml: string): SitemapEntry[] {
  const urlBlocks = xml.match(/<url>[\s\S]*?<\/url>/g) || [];
  return urlBlocks.map((block) => {
    const locMatch = block.match(/<loc>([^<]+)<\/loc>/);
    const loc = locMatch ? locMatch[1].trim() : '';
    const alternates: Array<{ hreflang: string; href: string }> = [];
    const altRegex = /<xhtml:link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/>/g;
    let m: RegExpExecArray | null;
    while ((m = altRegex.exec(block)) !== null) {
      alternates.push({ hreflang: m[1], href: m[2] });
    }
    return { loc, alternates };
  });
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBodyWithoutScripts(html: string): string {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : html;
  return body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
}

function extractMainOrFallbackContent(body: string): { html: string; mode: 'dom' | 'fallback' } {
  const mainMatch = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch && stripTags(mainMatch[1]).length > 0) {
    return { html: mainMatch[1], mode: 'dom' };
  }
  const noscriptMatch = body.match(/<noscript\b[^>]*>([\s\S]*?)<\/noscript>/i);
  return { html: noscriptMatch ? noscriptMatch[1] : body, mode: 'fallback' };
}

function extractHeadings(html: string): Array<{ level: number; text: string }> {
  const headings: Array<{ level: number; text: string }> = [];
  const regex = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    headings.push({
      level: Number(match[1]),
      text: stripTags(match[2]),
    });
  }
  return headings;
}

function main(): void {
  const rootDir = path.resolve(import.meta.dirname, '..');
  const target = process.argv.find((a) => a.startsWith('--target='))?.split('=')[1] || 'root';
  const isSiteTarget = target === 'site';
  const isLabsTarget = target === 'labs';
  const appDir = isSiteTarget
    ? path.resolve(rootDir, 'apps/site')
    : isLabsTarget
      ? path.resolve(rootDir, 'apps/labs')
      : rootDir;
  const activeBaseUrl = isLabsTarget ? 'https://labs.yesode.com' : BASE_URL;
  const distDir = path.resolve(appDir, 'dist');
  const sitemapPath = path.resolve(appDir, 'public/sitemap.xml');

  if (!fs.existsSync(sitemapPath)) {
    throw new Error('public/sitemap.xml not found. Run generate:sitemap first.');
  }
  if (!fs.existsSync(distDir)) {
    throw new Error('dist directory not found. Run build/prerender first.');
  }

  const sitemapEntries = parseSitemap(fs.readFileSync(sitemapPath, 'utf8'));
  if (sitemapEntries.length === 0) {
    throw new Error('No <url> entries found in public/sitemap.xml.');
  }

  const errors: string[] = [];
  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  const h1Texts = new Map<string, string[]>();
  const contentHashes = new Map<string, string[]>();

  let domPages = 0;
  let fallbackPages = 0;

  for (const entry of sitemapEntries) {
    if (
      isSiteTarget &&
      /\/(ferramentas|tools|herramientas|admin|login)(\/|$)/i.test(entry.loc)
    ) {
      errors.push(`[boundary] ${entry.loc} must not appear in apps/site sitemap`);
    }
    const route = entry.loc.replace(activeBaseUrl, '').replace(/^\/+/, '');
    const htmlPath = path.join(distDir, route, 'index.html');

    if (!fs.existsSync(htmlPath)) {
      errors.push(`[missing] ${entry.loc} -> expected ${htmlPath}`);
      continue;
    }

    const html = fs.readFileSync(htmlPath, 'utf8');

    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    const title = titleMatch ? decodeHtmlEntities(titleMatch[1].trim()) : '';
    if (!title) {
      errors.push(`[title] ${route}: missing <title>`);
    } else {
      titles.set(title, [...(titles.get(title) || []), route]);
    }

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"\s*\/?>/i);
    const desc = descMatch ? decodeHtmlEntities(descMatch[1].trim()) : '';
    if (!desc) {
      errors.push(`[description] ${route}: missing meta description`);
    } else {
      descriptions.set(desc, [...(descriptions.get(desc) || []), route]);
    }

    const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"\s*\/?>/i);
    const canonical = canonicalMatch ? canonicalMatch[1].trim() : '';
    if (canonical !== entry.loc) {
      errors.push(`[canonical] ${route}: expected "${entry.loc}", got "${canonical}"`);
    }

    const htmlAlts = new Map<string, string>();
    const altRegex = /<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/?>/gi;
    let altMatch: RegExpExecArray | null;
    while ((altMatch = altRegex.exec(html)) !== null) {
      htmlAlts.set(altMatch[1], altMatch[2]);
    }
    for (const alt of entry.alternates) {
      const actualHref = htmlAlts.get(alt.hreflang);
      if (actualHref !== alt.href) {
        errors.push(
          `[hreflang] ${route}: hreflang="${alt.hreflang}" expected "${alt.href}", got "${actualHref || 'missing'}"`
        );
      }
    }

    const jsonLdMatch = html.match(
      /<script\s+id="yesode-dynamic-seo-jsonld"\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i
    );
    if (!jsonLdMatch) {
      errors.push(`[jsonld] ${route}: missing yesode-dynamic-seo-jsonld script`);
    } else {
      try {
        JSON.parse(jsonLdMatch[1]);
      } catch (err) {
        errors.push(`[jsonld] ${route}: invalid JSON-LD (${(err as Error).message})`);
      }
    }

    const body = extractBodyWithoutScripts(html);
    const { html: contentHtml, mode } = extractMainOrFallbackContent(body);
    if (mode === 'dom') domPages += 1;
    else fallbackPages += 1;

    const headingScanHtml = mode === 'dom' ? body.replace(/<noscript[\s\S]*?<\/noscript>/gi, '') : contentHtml;
    const headings = extractHeadings(headingScanHtml);

    const h1Count = headings.filter((h) => h.level === 1).length;
    if (h1Count !== 1) {
      errors.push(`[headings] ${route}: expected exactly 1 <h1>, found ${h1Count}`);
    } else {
      const h1Text = headings.find((h) => h.level === 1)!.text;
      h1Texts.set(h1Text, [...(h1Texts.get(h1Text) || []), route]);
    }

    let prevLevel = 0;
    for (const h of headings) {
      if (prevLevel === 0 && h.level !== 1) {
        errors.push(`[headings] ${route}: first heading is <h${h.level}> ("${h.text}"), expected <h1>`);
      } else if (prevLevel > 0 && h.level > prevLevel + 1) {
        errors.push(
          `[headings] ${route}: skipped heading level <h${prevLevel}> -> <h${h.level}> ("${h.text}")`
        );
      }
      prevLevel = h.level;
    }

    const normalizedContent = stripTags(contentHtml).toLowerCase();
    if (normalizedContent.length < 40) {
      errors.push(`[content] ${route}: extracted content too short (${normalizedContent.length} chars)`);
    } else {
      const hash = crypto.createHash('sha256').update(normalizedContent).digest('hex');
      contentHashes.set(hash, [...(contentHashes.get(hash) || []), route]);
    }
  }

  for (const [title, routes] of titles.entries()) {
    if (routes.length > 1) {
      errors.push(`[duplicate-title] "${title}" shared by: ${routes.join(', ')}`);
    }
  }

  for (const [desc, routes] of descriptions.entries()) {
    if (routes.length > 1) {
      errors.push(`[duplicate-description] "${desc.slice(0, 60)}..." shared by: ${routes.join(', ')}`);
    }
  }

  for (const [h1, routes] of h1Texts.entries()) {
    if (routes.length > 1) {
      errors.push(`[duplicate-h1] "${h1}" shared by: ${routes.join(', ')}`);
    }
  }

  for (const [, routes] of contentHashes.entries()) {
    if (routes.length > 1) {
      errors.push(`[duplicate-content] identical body content across: ${routes.join(', ')}`);
    }
  }

  console.log(
    `[verify:seo] Audited ${sitemapEntries.length} URLs (dom=${domPages}, static-fallback=${fallbackPages}).`
  );
  console.log(
    `[verify:seo] Unique titles=${titles.size}, descriptions=${descriptions.size}, h1s=${h1Texts.size}, content-hashes=${contentHashes.size}.`
  );

  if (errors.length > 0) {
    console.error(`[verify:seo] Found ${errors.length} SEO issue(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log('[verify:seo] OK: Zero heading skips, zero duplicate content, and valid metadata on all routes.');
}

main();
