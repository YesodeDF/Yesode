export type SupportedLang = 'pt' | 'en' | 'es';
export type ToolTab = 'qr' | 'media' | 'sticker';
export type StrategicPage = 'enterprise' | 'business' | 'cases' | 'about';
export type ServiceSlug =
  | 'modernization'
  | 'integration'
  | 'automation'
  | 'architecture'
  | 'custom_software'
  | 'devops';
export type InsightSlug =
  | 'custom-architecture'
  | 'legacy-modernization'
  | 'automation-roi'
  | 'erp-crm-integration'
  | 'applied-ai-roi'
  | 'engineering-vs-software-house'
  | 'dora-observability-practice';

export const BASE_URL = 'https://yesode.com';
export const DEFAULT_LANG: SupportedLang = 'pt';
export const SUPPORTED_LANGS: SupportedLang[] = ['pt', 'en', 'es'];

export const TOOL_HUB_SEGMENTS: Record<SupportedLang, string> = {
  pt: 'ferramentas',
  en: 'tools',
  es: 'herramientas',
};

export const TOOL_SLUGS: Record<ToolTab, Record<SupportedLang, string>> = {
  qr: {
    pt: 'gerador-qr-code-pix',
    en: 'qr-code-pix-generator',
    es: 'generador-codigo-qr-pix',
  },
  media: {
    pt: 'baixar-videos-youtube-redes-sociais',
    en: 'youtube-social-video-downloader',
    es: 'descargar-videos-youtube-redes-sociales',
  },
  sticker: {
    pt: 'criar-figurinha-whatsapp',
    en: 'whatsapp-sticker-maker',
    es: 'crear-stickers-whatsapp',
  },
};

export const LEGAL_SLUGS: Record<'privacy' | 'terms', Record<SupportedLang, string>> = {
  privacy: {
    pt: 'politica-de-privacidade',
    en: 'privacy-policy',
    es: 'politica-de-privacidad',
  },
  terms: {
    pt: 'termos-de-uso',
    en: 'terms-of-use',
    es: 'terminos-de-uso',
  },
};

export const STRATEGIC_SLUGS: Record<StrategicPage, Record<SupportedLang, string>> = {
  enterprise: {
    pt: 'enterprise',
    en: 'enterprise',
    es: 'enterprise',
  },
  business: {
    pt: 'business',
    en: 'business',
    es: 'business',
  },
  cases: {
    pt: 'cases',
    en: 'case-studies',
    es: 'casos-de-estudio',
  },
  about: {
    pt: 'sobre',
    en: 'about',
    es: 'nosotros',
  },
};

export const SERVICE_HUB_SEGMENTS: Record<SupportedLang, string> = {
  pt: 'servicos',
  en: 'services',
  es: 'servicios',
};

export const SERVICE_SLUGS: Record<ServiceSlug, Record<SupportedLang, string>> = {
  modernization: {
    pt: 'modernizacao-de-sistemas',
    en: 'legacy-modernization',
    es: 'modernizacion-de-sistemas',
  },
  integration: {
    pt: 'integracao-erp-crm',
    en: 'erp-crm-integration',
    es: 'integracion-erp-crm',
  },
  automation: {
    pt: 'automacao-processos-ia',
    en: 'ai-process-automation',
    es: 'automatizacion-procesos-ia',
  },
  architecture: {
    pt: 'arquitetura-de-software',
    en: 'software-architecture',
    es: 'arquitectura-de-software',
  },
  custom_software: {
    pt: 'software-sob-medida',
    en: 'custom-software',
    es: 'software-a-medida',
  },
  devops: {
    pt: 'devops-observabilidade',
    en: 'devops-observability',
    es: 'devops-observabilidad',
  },
};

export const ALL_SERVICE_SLUGS: ServiceSlug[] = [
  'modernization',
  'integration',
  'automation',
  'architecture',
  'custom_software',
  'devops',
];

export const INSIGHT_HUB_SEGMENTS: Record<SupportedLang, string> = {
  pt: 'insights',
  en: 'insights',
  es: 'insights',
};

export const INSIGHT_SLUGS: Record<InsightSlug, Record<SupportedLang, string>> = {
  'custom-architecture': {
    pt: 'arquitetura-propria-vs-saas',
    en: 'when-to-build-custom-architecture',
    es: 'arquitectura-propia-vs-saas',
  },
  'legacy-modernization': {
    pt: 'modernizacao-legado-strangler-fig',
    en: 'legacy-modernization-strangler-fig',
    es: 'modernizacion-legado-strangler-fig',
  },
  'automation-roi': {
    pt: 'roi-automacao-processos-empresariais',
    en: 'business-process-automation-roi',
    es: 'roi-automatizacion-procesos',
  },
  'erp-crm-integration': {
    pt: 'integracao-erp-crm-idempotencia',
    en: 'resilient-erp-crm-integration',
    es: 'integracion-erp-crm-idempotencia',
  },
  'applied-ai-roi': {
    pt: 'ia-aplicada-empresas-roi-real',
    en: 'applied-ai-enterprise-roi',
    es: 'ia-aplicada-empresas-roi',
  },
  'engineering-vs-software-house': {
    pt: 'consultoria-engenharia-vs-software-house',
    en: 'engineering-consultancy-vs-software-house',
    es: 'consultoria-ingenieria-vs-software-house',
  },
  'dora-observability-practice': {
    pt: 'metricas-dora-observabilidade-pratica',
    en: 'dora-metrics-observability-practice',
    es: 'metricas-dora-observabilidad-practica',
  },
};

export const ALL_INSIGHT_SLUGS: InsightSlug[] = [
  'custom-architecture',
  'legacy-modernization',
  'automation-roi',
  'erp-crm-integration',
  'applied-ai-roi',
  'engineering-vs-software-house',
  'dora-observability-practice',
];

export function normalizeLang(lang?: string): SupportedLang {
  if (lang === 'en' || lang === 'es' || lang === 'pt') return lang;
  return DEFAULT_LANG;
}

export function getLocaleCode(lang: SupportedLang): string {
  if (lang === 'pt') return 'pt_BR';
  if (lang === 'en') return 'en_US';
  return 'es_ES';
}

export function getToolPath(lang: SupportedLang, tab?: ToolTab): string {
  const hub = TOOL_HUB_SEGMENTS[lang];
  if (!tab) return `/${lang}/${hub}`;
  return `/${lang}/${hub}/${TOOL_SLUGS[tab][lang]}`;
}

export function getStrategicPath(lang: SupportedLang, page: StrategicPage): string {
  return `/${lang}/${STRATEGIC_SLUGS[page][lang]}`;
}

export function getServicePath(lang: SupportedLang, service: ServiceSlug): string {
  return `/${lang}/${SERVICE_HUB_SEGMENTS[lang]}/${SERVICE_SLUGS[service][lang]}`;
}

export function getServiceFromPathname(pathname: string): ServiceSlug | null {
  const parts = pathname.toLowerCase().replace(/^\/+|\/+$/g, '').split('/');
  const hubSeg = parts[1];
  const slugSeg = parts[2];
  if (!hubSeg || !slugSeg || !Object.values(SERVICE_HUB_SEGMENTS).includes(hubSeg)) {
    return null;
  }
  for (const slug of ALL_SERVICE_SLUGS) {
    if (Object.values(SERVICE_SLUGS[slug]).includes(slugSeg)) {
      return slug;
    }
  }
  return null;
}

export function getInsightPath(lang: SupportedLang, slug?: InsightSlug): string {
  const hub = INSIGHT_HUB_SEGMENTS[lang];
  if (!slug) return `/${lang}/${hub}`;
  return `/${lang}/${hub}/${INSIGHT_SLUGS[slug][lang]}`;
}

export function getInsightFromPathname(pathname: string): InsightSlug | null {
  const parts = pathname.toLowerCase().replace(/^\/+|\/+$/g, '').split('/');
  const hubSeg = parts[1];
  const slugSeg = parts[2];
  if (!hubSeg || !slugSeg || !Object.values(INSIGHT_HUB_SEGMENTS).includes(hubSeg)) {
    return null;
  }
  for (const slug of ALL_INSIGHT_SLUGS) {
    if (Object.values(INSIGHT_SLUGS[slug]).includes(slugSeg)) {
      return slug;
    }
  }
  return null;
}

export function getLegalPath(lang: SupportedLang, type: 'privacy' | 'terms'): string {
  return `/${lang}/${LEGAL_SLUGS[type][lang]}`;
}

export function getTabFromPathname(pathname: string): ToolTab {
  const normalized = pathname.toLowerCase();
  if (
    normalized.includes('baixar-videos') ||
    normalized.includes('media-downloader') ||
    normalized.includes('youtube-social-video-downloader') ||
    normalized.includes('descargar-videos')
  ) {
    return 'media';
  }
  if (
    normalized.includes('criar-figurinha-whatsapp') ||
    normalized.includes('whatsapp-sticker-maker') ||
    normalized.includes('crear-stickers-whatsapp')
  ) {
    return 'sticker';
  }
  return 'qr';
}

export interface AlternateLink {
  hreflang: string;
  href: string;
}

function withPtBrAndDefault(
  pathBuilder: (lang: SupportedLang) => string
): AlternateLink[] {
  const links: AlternateLink[] = [
    {
      hreflang: 'pt-BR',
      href: `${BASE_URL}${pathBuilder('pt')}`,
    },
    ...SUPPORTED_LANGS.map((l) => ({
      hreflang: l,
      href: `${BASE_URL}${pathBuilder(l)}`,
    })),
    {
      hreflang: 'x-default',
      href: `${BASE_URL}${pathBuilder(DEFAULT_LANG)}`,
    },
  ];
  return links;
}

export function getToolAlternates(tab?: ToolTab): AlternateLink[] {
  return withPtBrAndDefault((l) => getToolPath(l, tab));
}

export function getHomeAlternates(): AlternateLink[] {
  return withPtBrAndDefault((l) => `/${l}`);
}

export function getLegalAlternates(type: 'privacy' | 'terms'): AlternateLink[] {
  return withPtBrAndDefault((l) => getLegalPath(l, type));
}

export function getStrategicAlternates(page: StrategicPage): AlternateLink[] {
  return withPtBrAndDefault((l) => getStrategicPath(l, page));
}

export function getServiceAlternates(service: ServiceSlug): AlternateLink[] {
  return withPtBrAndDefault((l) => getServicePath(l, service));
}

export function getInsightAlternates(slug?: InsightSlug): AlternateLink[] {
  return withPtBrAndDefault((l) => getInsightPath(l, slug));
}

/**
 * Translates any localized route pathname to its equivalent in `targetLang`.
 */
export function translateRoutePath(pathname: string, targetLang: SupportedLang): string {
  const clean = pathname.replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean);

  if (parts.length === 0) {
    return `/${targetLang}`;
  }

  const hasLangPrefix = ['pt', 'en', 'es'].includes(parts[0]);
  const rest = hasLangPrefix ? parts.slice(1) : parts;

  if (rest.length === 0) {
    return `/${targetLang}`;
  }

  const first = rest[0].toLowerCase();

  // Check Tools Hub & specific tool tabs
  if (Object.values(TOOL_HUB_SEGMENTS).includes(first)) {
    if (rest.length === 1) {
      return getToolPath(targetLang);
    }
    const tab = getTabFromPathname(clean);
    return getToolPath(targetLang, tab);
  }

  // Check Service routes
  if (Object.values(SERVICE_HUB_SEGMENTS).includes(first)) {
    const svc = getServiceFromPathname(clean);
    if (svc) {
      return getServicePath(targetLang, svc);
    }
  }

  // Check Insights routes
  if (Object.values(INSIGHT_HUB_SEGMENTS).includes(first)) {
    if (rest.length === 1) {
      return getInsightPath(targetLang);
    }
    const insight = getInsightFromPathname(clean);
    if (insight) {
      return getInsightPath(targetLang, insight);
    }
  }

  // Check Legal routes
  if (Object.values(LEGAL_SLUGS.privacy).includes(first)) {
    return getLegalPath(targetLang, 'privacy');
  }
  if (Object.values(LEGAL_SLUGS.terms).includes(first)) {
    return getLegalPath(targetLang, 'terms');
  }

  // Check Strategic routes
  if (Object.values(STRATEGIC_SLUGS.enterprise).includes(first)) {
    return getStrategicPath(targetLang, 'enterprise');
  }
  if (Object.values(STRATEGIC_SLUGS.business).includes(first)) {
    return getStrategicPath(targetLang, 'business');
  }
  if (Object.values(STRATEGIC_SLUGS.cases).includes(first) || first === 'cases') {
    return getStrategicPath(targetLang, 'cases');
  }

  return `/${targetLang}/${rest.join('/')}`;
}
