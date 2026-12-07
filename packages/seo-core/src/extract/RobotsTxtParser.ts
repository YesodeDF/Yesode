export interface RobotsRuleGroup {
  userAgents: string[];
  allow: string[];
  disallow: string[];
  crawlDelaySeconds: number | null;
}

export interface ParsedRobotsTxt {
  groups: RobotsRuleGroup[];
  sitemaps: string[];
}

export function parseRobotsTxt(raw: string): ParsedRobotsTxt {
  const groups: RobotsRuleGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsRuleGroup | null = null;
  let seenRuleInGroup = false;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'sitemap') {
      if (value && !sitemaps.includes(value)) sitemaps.push(value);
      continue;
    }

    if (directive === 'user-agent') {
      if (!current || seenRuleInGroup) {
        current = { userAgents: [], allow: [], disallow: [], crawlDelaySeconds: null };
        groups.push(current);
        seenRuleInGroup = false;
      }
      if (value) current.userAgents.push(value.toLowerCase());
      continue;
    }

    if (!current) continue;
    seenRuleInGroup = true;

    if (directive === 'disallow') {
      if (value) current.disallow.push(value);
    } else if (directive === 'allow') {
      if (value) current.allow.push(value);
    } else if (directive === 'crawl-delay') {
      const n = Number.parseFloat(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelaySeconds = n;
    }
  }

  return { groups, sitemaps };
}

function matchesRobotsPattern(pathname: string, pattern: string): boolean {
  if (!pattern) return false;
  const anchoredEnd = pattern.endsWith('$');
  const body = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const escaped = body.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  const re = new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`);
  return re.test(pathname);
}

export function isUrlAllowedByRobots(
  pathnameWithSearch: string,
  parsed: ParsedRobotsTxt,
  botName = 'yesodesearchbot',
): boolean {
  const bot = botName.toLowerCase();
  const specific = parsed.groups.filter((g) => g.userAgents.some((ua) => bot.includes(ua) && ua !== '*'));
  const wildcard = parsed.groups.filter((g) => g.userAgents.includes('*'));
  const activeGroups = specific.length > 0 ? specific : wildcard;

  if (activeGroups.length === 0) return true;

  let bestAllowLen = -1;
  let bestDisallowLen = -1;
  for (const group of activeGroups) {
    for (const pattern of group.allow) {
      if (matchesRobotsPattern(pathnameWithSearch, pattern)) {
        bestAllowLen = Math.max(bestAllowLen, pattern.length);
      }
    }
    for (const pattern of group.disallow) {
      if (matchesRobotsPattern(pathnameWithSearch, pattern)) {
        bestDisallowLen = Math.max(bestDisallowLen, pattern.length);
      }
    }
  }

  if (bestDisallowLen === -1) return true;
  return bestAllowLen >= bestDisallowLen;
}
