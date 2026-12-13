import type React from 'react';
import {
  Activity,
  Binary,
  Braces,
  Fingerprint,
  Layers,
  QrCode,
  Regex,
  ScanQrCode,
  SearchCheck,
  ShieldCheck,
  Smile,
  Video,
} from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';

export type ToolStatus = 'available' | 'maintenance' | 'development' | 'internal' | 'deprecated';
export type ToolCategory = 'business' | 'development' | 'productivity' | 'finance' | 'media';

export interface ToolAccentStyle {
  iconBox: string;
  borderHover: string;
  titleHover: string;
  arrow: string;
}

export interface ToolDefinition {
  id: string;
  slug: string;
  category: ToolCategory;
  status: ToolStatus;
  featured: boolean;
  indexable: boolean;
  processing: 'local' | 'server' | 'hybrid';
  requiresAuthentication: boolean;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: ToolAccentStyle;
  name: Record<SupportedLang, string>;
  description: Record<SupportedLang, string>;
  keywords: Record<SupportedLang, string[]>;
}

export const TOOL_REGISTRY: readonly ToolDefinition[] = [
  {
    id: 'observatory',
    slug: 'observatory',
    category: 'business',
    status: 'available',
    featured: true,
    indexable: true,
    processing: 'hybrid',
    requiresAuthentication: false,
    icon: Activity,
    accentClass: {
      iconBox: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
      borderHover: 'hover:border-emerald-500/70 focus-within:border-emerald-500',
      titleHover: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-400',
      arrow: 'text-emerald-700 dark:text-emerald-400',
    },
    name: {
      pt: 'Yesode Observatory',
      en: 'Yesode Observatory',
      es: 'Yesode Observatory',
    },
    description: {
      pt: 'Diagnóstico HTTP, HTTPS, cabeçalhos de segurança e tempo de resposta do seu site.',
      en: 'Inspect HTTP status, HTTPS, security headers and response time for any public URL.',
      es: 'Comprueba el estado HTTP, HTTPS, encabezados de seguridad y tiempo de respuesta.',
    },
    keywords: {
      pt: ['site', 'status', 'uptime', 'http', 'https', 'headers', 'monitoramento'],
      en: ['website', 'status', 'uptime', 'http', 'https', 'headers', 'monitoring'],
      es: ['sitio', 'estado', 'uptime', 'http', 'https', 'encabezados', 'monitoreo'],
    },
  },
  {
    id: 'search-intelligence',
    slug: 'search-intelligence',
    category: 'business',
    status: 'available',
    featured: true,
    indexable: true,
    processing: 'hybrid',
    requiresAuthentication: false,
    icon: SearchCheck,
    accentClass: {
      iconBox: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-400',
      borderHover: 'hover:border-sky-500/70 focus-within:border-sky-500',
      titleHover: 'group-hover:text-sky-700 dark:group-hover:text-sky-400',
      arrow: 'text-sky-700 dark:text-sky-400',
    },
    name: {
      pt: 'Search Intelligence (SEO & GEO)',
      en: 'Search Intelligence (SEO & GEO)',
      es: 'Search Intelligence (SEO y GEO)',
    },
    description: {
      pt: 'Auditoria gratuita de SEO técnico, indexabilidade e preparação para mecanismos de IA.',
      en: 'Free technical SEO, indexability and AI search readiness audit for your website.',
      es: 'Auditoría gratuita de SEO técnico, indexabilidad y preparación para motores de IA.',
    },
    keywords: {
      pt: ['seo', 'geo', 'google', 'ia', 'auditoria', 'indexacao', 'sitemap', 'robots'],
      en: ['seo', 'geo', 'google', 'ai', 'audit', 'indexability', 'sitemap', 'robots'],
      es: ['seo', 'geo', 'google', 'ia', 'auditoria', 'indexacion', 'sitemap', 'robots'],
    },
  },
  {
    id: 'pix',
    slug: 'pix',
    category: 'finance',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: QrCode,
    accentClass: {
      iconBox: 'border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-400',
      borderHover: 'hover:border-teal-500/70 focus-within:border-teal-500',
      titleHover: 'group-hover:text-teal-700 dark:group-hover:text-teal-400',
      arrow: 'text-teal-700 dark:text-teal-400',
    },
    name: {
      pt: 'Gerador de QR Code Pix',
      en: 'Pix QR Code Generator',
      es: 'Generador de QR Code Pix',
    },
    description: {
      pt: 'Gere QR Codes Pix estáticos no padrão EMV BACEN, 100% no navegador.',
      en: 'Generate EMV BACEN Pix QR codes in seconds, 100% client-side.',
      es: 'Genera códigos QR Pix EMV BACEN en segundos, 100% en el navegador.',
    },
    keywords: {
      pt: ['pix', 'qr', 'pagamento', 'emv', 'bacen', 'copia e cola'],
      en: ['pix', 'qr', 'payment', 'emv', 'brazil'],
      es: ['pix', 'qr', 'pago', 'emv', 'brasil'],
    },
  },
  {
    id: 'json-formatter',
    slug: 'json-formatter',
    category: 'development',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: Braces,
    accentClass: {
      iconBox: 'border-orange-500/40 bg-orange-500/10 text-orange-700 dark:text-orange-400',
      borderHover: 'hover:border-orange-500/70 focus-within:border-orange-500',
      titleHover: 'group-hover:text-orange-700 dark:group-hover:text-orange-400',
      arrow: 'text-orange-700 dark:text-orange-400',
    },
    name: {
      pt: 'Formatador e Validador JSON',
      en: 'JSON Formatter & Validator',
      es: 'Formateador y Validador JSON',
    },
    description: {
      pt: 'Formate, minifique e valide JSON preservando números grandes e chaves.',
      en: 'Format, minify and validate JSON while preserving exact numeric literals.',
      es: 'Formatea, minifica y valida JSON conservando literales numéricos.',
    },
    keywords: {
      pt: ['json', 'formatar', 'validar', 'minificar', 'api', 'payload'],
      en: ['json', 'format', 'validate', 'minify', 'api', 'payload'],
      es: ['json', 'formatear', 'validar', 'minificar', 'api'],
    },
  },
  {
    id: 'qr-code-generator',
    slug: 'qr-code-generator',
    category: 'productivity',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: ScanQrCode,
    accentClass: {
      iconBox: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400',
      borderHover: 'hover:border-cyan-500/70 focus-within:border-cyan-500',
      titleHover: 'group-hover:text-cyan-700 dark:group-hover:text-cyan-400',
      arrow: 'text-cyan-700 dark:text-cyan-400',
    },
    name: {
      pt: 'Gerador de QR Code',
      en: 'QR Code Generator',
      es: 'Generador de QR Code',
    },
    description: {
      pt: 'Crie QR Codes para links e textos com exportação em SVG e PNG.',
      en: 'Create QR codes for URLs and text with instant SVG and PNG export.',
      es: 'Crea códigos QR para enlaces y texto con exportación SVG y PNG.',
    },
    keywords: {
      pt: ['qr', 'qrcode', 'svg', 'png', 'link', 'url'],
      en: ['qr', 'qrcode', 'svg', 'png', 'link', 'url'],
      es: ['qr', 'qrcode', 'svg', 'png', 'enlace', 'url'],
    },
  },
  {
    id: 'base-encoder',
    slug: 'base-encoder',
    category: 'development',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: Binary,
    accentClass: {
      iconBox: 'border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-400',
      borderHover: 'hover:border-violet-500/70 focus-within:border-violet-500',
      titleHover: 'group-hover:text-violet-700 dark:group-hover:text-violet-400',
      arrow: 'text-violet-700 dark:text-violet-400',
    },
    name: {
      pt: 'Codificador Base64 & Base64URL',
      en: 'Base64 & Base64URL Encoder',
      es: 'Codificador Base64 y Base64URL',
    },
    description: {
      pt: 'Codifique e decodifique texto UTF-8 e payloads Base64URL no navegador.',
      en: 'Encode and decode UTF-8 text and Base64URL payloads in your browser.',
      es: 'Codifica y decodifica texto UTF-8 y cargas Base64URL en el navegador.',
    },
    keywords: {
      pt: ['base64', 'base64url', 'utf8', 'encode', 'decode', 'jwt'],
      en: ['base64', 'base64url', 'utf8', 'encode', 'decode', 'jwt'],
      es: ['base64', 'base64url', 'utf8', 'codificar', 'decodificar'],
    },
  },
  {
    id: 'uuid-generator',
    slug: 'uuid-generator',
    category: 'development',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: Fingerprint,
    accentClass: {
      iconBox: 'border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-400',
      borderHover: 'hover:border-fuchsia-500/70 focus-within:border-fuchsia-500',
      titleHover: 'group-hover:text-fuchsia-700 dark:group-hover:text-fuchsia-400',
      arrow: 'text-fuchsia-700 dark:text-fuchsia-400',
    },
    name: {
      pt: 'Gerador de UUID v4 e Tokens',
      en: 'UUID v4 & Token Generator',
      es: 'Generador de UUID v4 y Tokens',
    },
    description: {
      pt: 'Gere lotes de UUID v4, hex e tokens seguros via Web Crypto.',
      en: 'Generate batches of UUID v4, hex IDs and tokens via Web Crypto.',
      es: 'Genera lotes de UUID v4, hex y tokens seguros con Web Crypto.',
    },
    keywords: {
      pt: ['uuid', 'guid', 'token', 'idempotencia', 'chave', 'crypto'],
      en: ['uuid', 'guid', 'token', 'idempotency', 'key', 'crypto'],
      es: ['uuid', 'guid', 'token', 'idempotencia', 'clave'],
    },
  },
  {
    id: 'regex-tester',
    slug: 'regex-tester',
    category: 'development',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: Regex,
    accentClass: {
      iconBox: 'border-lime-600/40 bg-lime-500/10 text-lime-700 dark:text-lime-400',
      borderHover: 'hover:border-lime-600/70 focus-within:border-lime-500',
      titleHover: 'group-hover:text-lime-700 dark:group-hover:text-lime-400',
      arrow: 'text-lime-700 dark:text-lime-400',
    },
    name: {
      pt: 'Testador de Regex',
      en: 'Regex Tester',
      es: 'Probador de Regex',
    },
    description: {
      pt: 'Teste expressões regulares, flags e grupos de captura com guarda ReDoS.',
      en: 'Test regular expressions, flags and capture groups with ReDoS protection.',
      es: 'Prueba expresiones regulares, flags y grupos con protección ReDoS.',
    },
    keywords: {
      pt: ['regex', 'expressao regular', 'grupos', 'pattern', 'match'],
      en: ['regex', 'regular expression', 'groups', 'pattern', 'match'],
      es: ['regex', 'expresion regular', 'grupos', 'patron'],
    },
  },
  {
    id: 'sticker',
    slug: 'sticker',
    category: 'media',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'local',
    requiresAuthentication: false,
    icon: Smile,
    accentClass: {
      iconBox: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
      borderHover: 'hover:border-amber-500/70 focus-within:border-amber-500',
      titleHover: 'group-hover:text-amber-700 dark:group-hover:text-amber-400',
      arrow: 'text-amber-700 dark:text-amber-400',
    },
    name: {
      pt: 'WhatsApp Sticker Studio',
      en: 'WhatsApp Sticker Studio',
      es: 'Estudio de Stickers WhatsApp',
    },
    description: {
      pt: 'Converta imagens em figurinhas WebP 512x512 prontas para o WhatsApp.',
      en: 'Convert images into 512x512 WebP stickers ready for WhatsApp.',
      es: 'Convierte imágenes en stickers WebP 512x512 listos para WhatsApp.',
    },
    keywords: {
      pt: ['sticker', 'figurinha', 'whatsapp', 'webp', 'imagem'],
      en: ['sticker', 'whatsapp', 'webp', 'image', 'converter'],
      es: ['sticker', 'whatsapp', 'webp', 'imagen'],
    },
  },
  {
    id: 'media',
    slug: 'media',
    category: 'media',
    status: 'available',
    featured: false,
    indexable: true,
    processing: 'server',
    requiresAuthentication: false,
    icon: Video,
    accentClass: {
      iconBox: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-400',
      borderHover: 'hover:border-rose-500/70 focus-within:border-rose-500',
      titleHover: 'group-hover:text-rose-700 dark:group-hover:text-rose-400',
      arrow: 'text-rose-700 dark:text-rose-400',
    },
    name: {
      pt: 'Media Downloader',
      en: 'Media Downloader',
      es: 'Descargador de Medios',
    },
    description: {
      pt: 'Consulte metadados e baixe vídeos ou áudios públicos autorizados.',
      en: 'Inspect metadata and download authorized public video or audio streams.',
      es: 'Extrae metadatos y descarga videos o audios públicos autorizados.',
    },
    keywords: {
      pt: ['media', 'video', 'audio', 'download', 'mp4', 'mp3'],
      en: ['media', 'video', 'audio', 'download', 'mp4', 'mp3'],
      es: ['media', 'video', 'audio', 'descargar', 'mp4', 'mp3'],
    },
  },
  // Internal engineering labs kept out of public discovery
  {
    id: 'idempotency',
    slug: 'idempotency',
    category: 'development',
    status: 'internal',
    featured: false,
    indexable: false,
    processing: 'local',
    requiresAuthentication: false,
    icon: ShieldCheck,
    accentClass: {
      iconBox: 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-400',
      borderHover: 'hover:border-blue-500/70',
      titleHover: 'group-hover:text-blue-700 dark:group-hover:text-blue-400',
      arrow: 'text-blue-700 dark:text-blue-400',
    },
    name: {
      pt: 'Idempotency & Webhook Lab',
      en: 'Idempotency & Webhook Lab',
      es: 'Idempotency & Webhook Lab',
    },
    description: {
      pt: 'Laboratório interno de webhooks e idempotência.',
      en: 'Internal webhook and idempotency lab.',
      es: 'Laboratorio interno de webhooks e idempotencia.',
    },
    keywords: { pt: ['idempotency'], en: ['idempotency'], es: ['idempotency'] },
  },
  {
    id: 'outbox',
    slug: 'outbox',
    category: 'development',
    status: 'internal',
    featured: false,
    indexable: false,
    processing: 'local',
    requiresAuthentication: false,
    icon: Layers,
    accentClass: {
      iconBox: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400',
      borderHover: 'hover:border-indigo-500/70',
      titleHover: 'group-hover:text-indigo-700 dark:group-hover:text-indigo-400',
      arrow: 'text-indigo-700 dark:text-indigo-400',
    },
    name: {
      pt: 'Unit of Work & Outbox Lab',
      en: 'Unit of Work & Outbox Lab',
      es: 'Unit of Work & Outbox Lab',
    },
    description: {
      pt: 'Laboratório interno de Outbox Pattern.',
      en: 'Internal Outbox Pattern lab.',
      es: 'Laboratorio interno de Outbox Pattern.',
    },
    keywords: { pt: ['outbox'], en: ['outbox'], es: ['outbox'] },
  },
];

export function getPublicHubTools(): ToolDefinition[] {
  return TOOL_REGISTRY.filter((tool) => tool.status === 'available');
}

function normalizeSearchText(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function searchHubTools(
  tools: readonly ToolDefinition[],
  query: string,
  lang: SupportedLang,
): ToolDefinition[] {
  const q = normalizeSearchText(query);
  if (!q) return [...tools];
  return tools.filter((tool) => {
    const haystack = [
      tool.slug,
      tool.category,
      tool.name[lang],
      tool.description[lang],
      ...tool.keywords[lang],
    ]
      .map(normalizeSearchText)
      .join(' ');
    return haystack.includes(q);
  });
}

const FAVORITES_KEY = 'yesode_labs_favorites_v1';
const RECENT_KEY = 'yesode_labs_recent_v1';

export function readStoredSlugs(key: 'favorites' | 'recent'): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key === 'favorites' ? FAVORITES_KEY : RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteSlug(slug: string): string[] {
  const current = readStoredSlugs('favorites');
  const next = current.includes(slug) ? current.filter((s) => s !== slug) : [slug, ...current].slice(0, 12);
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function recordRecentSlug(slug: string): string[] {
  const current = readStoredSlugs('recent').filter((s) => s !== slug);
  const next = [slug, ...current].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
