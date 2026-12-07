export type AccessPolicy = 'public' | 'authenticated' | 'restricted';
export type ExpectedIndexation = 'indexable' | 'noindex' | 'not_applicable';

export interface RoutePolicyRule {
  pathPattern: string;
  priority: number;
  accessPolicy: AccessPolicy;
  expectedIndexation: ExpectedIndexation;
}

export interface EffectiveRoutePolicy {
  accessPolicy: AccessPolicy;
  expectedIndexation: ExpectedIndexation;
  matchedPattern: string | null;
}

function globToRegex(pattern: string): RegExp {
  const normalized = pattern.startsWith('/') ? pattern : `/${pattern}`;
  const escaped = normalized
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '::DOUBLE_STAR::')
    .replace(/\*/g, '[^/]*')
    .replace(/::DOUBLE_STAR::/g, '.*');
  return new RegExp(`^${escaped}$`);
}

export function matchesPathPattern(pathname: string, pattern: string): boolean {
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const normalizedPattern = pattern.startsWith('/') ? pattern : `/${pattern}`;

  if (normalizedPattern === '/*' || normalizedPattern === '/**') return true;
  if (normalizedPattern.endsWith('/*')) {
    const prefix = normalizedPattern.slice(0, -2);
    if (normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`)) {
      return true;
    }
  }

  return globToRegex(normalizedPattern).test(normalizedPath);
}

export function resolveRoutePolicy(
  pathname: string,
  defaults: { accessPolicy: AccessPolicy; expectedIndexation: ExpectedIndexation },
  rules: RoutePolicyRule[],
): EffectiveRoutePolicy {
  const sorted = [...rules].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.pathPattern.length - a.pathPattern.length;
  });

  for (const rule of sorted) {
    if (matchesPathPattern(pathname, rule.pathPattern)) {
      return {
        accessPolicy: rule.accessPolicy,
        expectedIndexation: rule.expectedIndexation,
        matchedPattern: rule.pathPattern,
      };
    }
  }

  return {
    accessPolicy: defaults.accessPolicy,
    expectedIndexation: defaults.expectedIndexation,
    matchedPattern: null,
  };
}
