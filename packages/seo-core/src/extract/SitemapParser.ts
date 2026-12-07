export interface ParsedSitemapResult {
  kind: 'urlset' | 'sitemapindex' | 'unknown';
  urls: string[];
  childSitemaps: string[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractLocValues(xml: string, blockTag: string): string[] {
  const results: string[] = [];
  const blockRegex = new RegExp(`<${blockTag}\\b[^>]*>([\\s\\S]*?)<\\/${blockTag}>`, 'gi');
  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = blockRegex.exec(xml)) !== null) {
    const locMatch = blockMatch[1].match(/<loc>\s*([\s\S]*?)\s*<\/loc>/i);
    if (locMatch) {
      const cleaned = decodeXmlEntities(locMatch[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim());
      if (cleaned) results.push(cleaned);
    }
  }
  return results;
}

export function parseSitemapXml(xml: string): ParsedSitemapResult {
  if (/<sitemapindex\b/i.test(xml)) {
    return {
      kind: 'sitemapindex',
      urls: [],
      childSitemaps: extractLocValues(xml, 'sitemap'),
    };
  }
  if (/<urlset\b/i.test(xml)) {
    return {
      kind: 'urlset',
      urls: extractLocValues(xml, 'url'),
      childSitemaps: [],
    };
  }
  return { kind: 'unknown', urls: [], childSitemaps: [] };
}
