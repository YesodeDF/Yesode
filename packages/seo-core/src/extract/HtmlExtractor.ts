import crypto from 'node:crypto';

export interface HreflangEntry {
  lang: string;
  href: string;
}

export interface JsonLdBlock {
  raw: string;
  valid: boolean;
  error?: string;
  types: string[];
}

export interface ExtractedPageSignals {
  title: string;
  metaDescription: string;
  metaRobots: string;
  canonicalUrl: string;
  hreflangs: HreflangEntry[];
  h1List: string[];
  h2List: string[];
  jsonLdBlocks: JsonLdBlock[];
  htmlWordCount: number;
  mainContentHash: string;
  internalLinks: string[];
  externalLinks: string[];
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
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function parseAttributes(tagHtml: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m: RegExpExecArray | null;
  while ((m = attrRegex.exec(tagHtml)) !== null) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '').trim();
  }
  return attrs;
}

function extractMainHtml(html: string): string {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : html;
  const mainMatch = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch && stripTags(mainMatch[1]).length > 0) {
    return mainMatch[1];
  }
  return body
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ');
}

function collectTypes(node: unknown, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectTypes(item, out);
    return;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj['@type'] === 'string') out.add(obj['@type']);
  if (Array.isArray(obj['@type'])) {
    for (const t of obj['@type']) {
      if (typeof t === 'string') out.add(t);
    }
  }
  if (Array.isArray(obj['@graph'])) {
    collectTypes(obj['@graph'], out);
  }
}

export function extractHtmlSignals(html: string, baseUrl: string): ExtractedPageSignals {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? stripTags(titleMatch[1]) : '';

  let metaDescription = '';
  let metaRobots = '';
  const metaRegex = /<meta\b[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(html)) !== null) {
    const attrs = parseAttributes(metaMatch[0]);
    const name = (attrs.name || '').toLowerCase();
    if (name === 'description' && attrs.content !== undefined && !metaDescription) {
      metaDescription = attrs.content;
    } else if (name === 'robots' && attrs.content !== undefined) {
      metaRobots = metaRobots ? `${metaRobots}, ${attrs.content}` : attrs.content;
    }
  }

  let canonicalUrl = '';
  const hreflangs: HreflangEntry[] = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const attrs = parseAttributes(linkMatch[0]);
    const rel = (attrs.rel || '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical') && attrs.href && !canonicalUrl) {
      canonicalUrl = attrs.href;
    } else if (rel.includes('alternate') && attrs.hreflang && attrs.href) {
      hreflangs.push({ lang: attrs.hreflang, href: attrs.href });
    }
  }

  const h1List: string[] = [];
  const h1Regex = /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi;
  let h1Match: RegExpExecArray | null;
  while ((h1Match = h1Regex.exec(html)) !== null) {
    const text = stripTags(h1Match[1]);
    if (text) h1List.push(text);
  }

  const h2List: string[] = [];
  const h2Regex = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let h2Match: RegExpExecArray | null;
  while ((h2Match = h2Regex.exec(html)) !== null) {
    const text = stripTags(h2Match[1]);
    if (text) h2List.push(text);
  }

  const jsonLdBlocks: JsonLdBlock[] = [];
  const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = jsonLdRegex.exec(html)) !== null) {
    const raw = ldMatch[1].trim();
    try {
      const parsed = JSON.parse(raw);
      const types = new Set<string>();
      collectTypes(parsed, types);
      jsonLdBlocks.push({ raw, valid: true, types: [...types] });
    } catch (err) {
      jsonLdBlocks.push({ raw, valid: false, error: (err as Error).message, types: [] });
    }
  }

  const mainText = stripTags(extractMainHtml(html));
  const words = mainText ? mainText.split(' ').filter(Boolean) : [];
  const mainContentHash = crypto
    .createHash('sha256')
    .update(mainText.toLowerCase())
    .digest('hex');

  const internalLinks = new Set<string>();
  const externalLinks = new Set<string>();
  const baseOrigin = new URL(baseUrl).origin;

  const anchorRegex = /<a\b[^>]*>/gi;
  let aMatch: RegExpExecArray | null;
  while ((aMatch = anchorRegex.exec(html)) !== null) {
    const attrs = parseAttributes(aMatch[0]);
    const href = attrs.href;
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:)/i.test(href)) {
      continue;
    }
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;
      resolved.hash = '';
      if (resolved.origin === baseOrigin) {
        internalLinks.add(resolved.toString());
      } else {
        externalLinks.add(resolved.toString());
      }
    } catch {
      // Ignore malformed hrefs
    }
  }

  return {
    title,
    metaDescription,
    metaRobots,
    canonicalUrl,
    hreflangs,
    h1List,
    h2List,
    jsonLdBlocks,
    htmlWordCount: words.length,
    mainContentHash,
    internalLinks: [...internalLinks],
    externalLinks: [...externalLinks],
  };
}
