import type React from 'react';
import { Activity, Layers, QrCode, ShieldCheck, Smile, Video } from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';

export type LabsHubSlug = 'observatory' | 'idempotency' | 'outbox' | 'pix' | 'media' | 'sticker';

export interface LabsHubAppItem {
  slug: LabsHubSlug;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: {
    iconBox: string;
    borderHover: string;
    titleHover: string;
    arrow: string;
  };
  titles: Record<SupportedLang, string>;
  descriptions: Record<SupportedLang, string>;
}

export const LABS_HUB_APPS: readonly LabsHubAppItem[] = [
  {
    slug: 'observatory',
    icon: Activity,
    accentClass: {
      iconBox: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      borderHover: 'hover:border-emerald-500/70 focus-visible:border-emerald-500',
      titleHover: 'group-hover:text-emerald-600 dark:group-hover:text-emerald-400',
      arrow: 'text-emerald-600 dark:text-emerald-400',
    },
    titles: {
      pt: 'Observatory Live Demo',
      en: 'Observatory Live Demo',
      es: 'Observatory Live Demo',
    },
    descriptions: {
      pt: 'Simulação interativa de telemetria, latência p95 e resposta a incidentes.',
      en: 'Interactive simulation of telemetry, p95 latency, and incident response.',
      es: 'Simulación interactiva de telemetría, latencia p95 y respuesta a incidentes.',
    },
  },
  {
    slug: 'idempotency',
    icon: ShieldCheck,
    accentClass: {
      iconBox: 'border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400',
      borderHover: 'hover:border-blue-500/70 focus-visible:border-blue-500',
      titleHover: 'group-hover:text-blue-600 dark:group-hover:text-blue-400',
      arrow: 'text-blue-600 dark:text-blue-400',
    },
    titles: {
      pt: 'Idempotency & Webhook Lab',
      en: 'Idempotency & Webhook Lab',
      es: 'Idempotency & Webhook Lab',
    },
    descriptions: {
      pt: 'Demonstração de webhooks duplicados, Idempotency-Key, backoff e DLQ.',
      en: 'Interactive demo of duplicate webhooks, Idempotency-Key, backoff, and DLQ.',
      es: 'Demostración de webhooks duplicados, Idempotency-Key, backoff y DLQ.',
    },
  },
  {
    slug: 'outbox',
    icon: Layers,
    accentClass: {
      iconBox: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
      borderHover: 'hover:border-indigo-500/70 focus-visible:border-indigo-500',
      titleHover: 'group-hover:text-indigo-600 dark:group-hover:text-indigo-400',
      arrow: 'text-indigo-600 dark:text-indigo-400',
    },
    titles: {
      pt: 'Unit of Work & Outbox Lab',
      en: 'Unit of Work & Outbox Lab',
      es: 'Unit of Work & Outbox Lab',
    },
    descriptions: {
      pt: 'Comparação visual entre falha parcial e atomicidade com Outbox Pattern.',
      en: 'Visual comparison between partial failure and atomic Outbox Pattern.',
      es: 'Comparación visual entre falla parcial y atomicidad con Outbox Pattern.',
    },
  },
  {
    slug: 'pix',
    icon: QrCode,
    accentClass: {
      iconBox: 'border-teal-500/40 bg-teal-500/10 text-teal-600 dark:text-teal-400',
      borderHover: 'hover:border-teal-500/70 focus-visible:border-teal-500',
      titleHover: 'group-hover:text-teal-600 dark:group-hover:text-teal-400',
      arrow: 'text-teal-600 dark:text-teal-400',
    },
    titles: {
      pt: 'Gerador de QR Code Pix',
      en: 'Pix QR Code Generator',
      es: 'Generador de QR Code Pix',
    },
    descriptions: {
      pt: 'Gere QR Codes Pix estáticos no padrão EMV BACEN, 100% no navegador.',
      en: 'Generate EMV BACEN Pix QR codes in seconds, 100% client-side.',
      es: 'Genera códigos QR Pix EMV BACEN en segundos, 100% en el navegador.',
    },
  },
  {
    slug: 'media',
    icon: Video,
    accentClass: {
      iconBox: 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
      borderHover: 'hover:border-rose-500/70 focus-visible:border-rose-500',
      titleHover: 'group-hover:text-rose-600 dark:group-hover:text-rose-400',
      arrow: 'text-rose-600 dark:text-rose-400',
    },
    titles: {
      pt: 'Media Downloader',
      en: 'Media Downloader',
      es: 'Descargador de Medios',
    },
    descriptions: {
      pt: 'Extraia metadados e baixe vídeos ou áudios públicos em alta qualidade.',
      en: 'Inspect metadata and download public video or audio streams.',
      es: 'Extrae metadatos y descarga videos o audios públicos en alta calidad.',
    },
  },
  {
    slug: 'sticker',
    icon: Smile,
    accentClass: {
      iconBox: 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      borderHover: 'hover:border-amber-500/70 focus-visible:border-amber-500',
      titleHover: 'group-hover:text-amber-600 dark:group-hover:text-amber-400',
      arrow: 'text-amber-600 dark:text-amber-400',
    },
    titles: {
      pt: 'WhatsApp Sticker Studio',
      en: 'WhatsApp Sticker Studio',
      es: 'Estudio de Stickers WhatsApp',
    },
    descriptions: {
      pt: 'Converta imagens em figurinhas WebP 512x512 prontas para o WhatsApp.',
      en: 'Convert images into 512x512 WebP stickers ready for WhatsApp.',
      es: 'Convierte imágenes en stickers WebP 512x512 listos para WhatsApp.',
    },
  },
];
