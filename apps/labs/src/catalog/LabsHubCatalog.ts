import type React from 'react';
import { Activity, QrCode, Smile, Video } from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';

export type LabsHubSlug = 'observatory' | 'pix' | 'media' | 'sticker';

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
      pt: 'Yesode Observatory',
      en: 'Yesode Observatory',
      es: 'Yesode Observatory',
    },
    descriptions: {
      pt: 'Verifique o status HTTP, HTTPS e tempo de resposta do seu site.',
      en: 'Check your website HTTP status, HTTPS and response time.',
      es: 'Comprueba el estado HTTP, HTTPS y tiempo de respuesta de tu sitio.',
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
