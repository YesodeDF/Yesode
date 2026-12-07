import React, { useEffect } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, ArrowRight, ArrowUpRight, QrCode, Smile, Video } from 'lucide-react';
import { HeaderShell, Footer, SeoHead } from '@yesode/shared/ui';
import { AuroraBackground, BlurText, ShinyText, SpotlightCard } from '@yesode/shared/reactbits';
import { QrGeneratorWorkspace } from '@/qr-pix/presentation/components/QrGeneratorWorkspace';
import { MediaDownloaderWorkspace } from '@/media-downloader/presentation/components/MediaDownloaderWorkspace';
import { WhatsAppStickerWorkspace } from '@/whatsapp-sticker/presentation/components/WhatsAppStickerWorkspace';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { trackObservatoryPageview } from '@yesode/shared/telemetry';
import { ObservatoryDemoPage } from '../observatory-demo/ObservatoryDemoPage';

const LABS_CARDS: Array<{
  slug: 'pix' | 'media' | 'sticker' | 'observatory';
  icon: React.ComponentType<{ className?: string }>;
  titles: Record<SupportedLang, string>;
  descriptions: Record<SupportedLang, string>;
}> = [
  {
    slug: 'pix',
    icon: QrCode,
    titles: {
      pt: 'Gerador de QR Code Pix',
      en: 'Pix QR Code Generator',
      es: 'Generador de QR Code Pix',
    },
    descriptions: {
      pt: 'Gere QR Codes Pix estáticos no padrão EMV BACEN em segundos, 100% no navegador.',
      en: 'Generate EMV BACEN Pix QR codes in seconds, 100% client-side.',
      es: 'Genera códigos QR Pix EMV BACEN en segundos, 100% en el navegador.',
    },
  },
  {
    slug: 'media',
    icon: Video,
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
  {
    slug: 'observatory',
    icon: Activity,
    titles: {
      pt: 'Observatory Live Demo',
      en: 'Observatory Live Demo',
      es: 'Observatory Live Demo',
    },
    descriptions: {
      pt: 'Explore uma simulação interativa de telemetria, latência p95 e resposta a incidentes.',
      en: 'Explore an interactive simulation of telemetry, p95 latency, and incident response.',
      es: 'Explora una simulación interactiva de telemetría, latencia p95 y respuesta a incidentes.',
    },
  },
];

const LanguageSync: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang: rawLang } = useParams<{ lang: string }>();
  const { i18n } = useTranslation();
  const lang = normalizeLang(rawLang);

  useEffect(() => {
    if (i18n.language !== lang) {
      i18n.changeLanguage(lang);
    }
    document.documentElement.lang = getLocaleCode(lang);
  }, [lang, i18n]);

  return <>{children}</>;
};

const LabsCatalogPage: React.FC = () => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);

  const headings: Record<SupportedLang, { title: string; subtitle: string; ctaSite: string }> = {
    pt: {
      title: 'Yesode Labs — Ferramentas Públicas e Demos Interativas',
      subtitle: 'Utilitários de alta performance e demonstrações técnicas mantidos pela engenharia da Yesode.',
      ctaSite: 'Conhecer a consultoria Yesode',
    },
    en: {
      title: 'Yesode Labs — Public Tools & Interactive Demos',
      subtitle: 'High-performance utilities and technical demonstrations engineered by Yesode.',
      ctaSite: 'Visit Yesode Consulting',
    },
    es: {
      title: 'Yesode Labs — Herramientas Públicas y Demos Interactivas',
      subtitle: 'Utilidades de alto rendimiento y demostraciones técnicas creadas por Yesode.',
      ctaSite: 'Visitar Yesode Consultoría',
    },
  };

  const copy = headings[lang];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={copy.title}
        description={copy.subtitle}
        canonicalUrl={`https://labs.yesode.com/${lang}`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage="https://labs.yesode.com/og-cover.png"
        alternates={[
          { hreflang: 'pt-BR', href: 'https://labs.yesode.com/pt' },
          { hreflang: 'pt', href: 'https://labs.yesode.com/pt' },
          { hreflang: 'en', href: 'https://labs.yesode.com/en' },
          { hreflang: 'es', href: 'https://labs.yesode.com/es' },
          { hreflang: 'x-default', href: 'https://labs.yesode.com/pt' },
        ]}
      />
      <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />

      <AuroraBackground className="flex-1">
      <main id="main" className="pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full">
        <div className="mb-12">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider bg-[var(--surface-elevated)] border border-[var(--border-subtle)] text-[var(--accent-gold)] mb-4">
            <ShinyText>Yesode Labs</ShinyText>
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight max-w-3xl">
            <BlurText text={copy.title} />
          </h1>
          <p className="mt-4 text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl">
            {copy.subtitle}
          </p>
          <div className="mt-6">
            <a
              href={`https://yesode.com/${lang}`}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-gold)] hover:underline"
            >
              {copy.ctaSite}
              <ArrowUpRight className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {LABS_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <SpotlightCard
                key={card.slug}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6 hover:border-[var(--accent-gold)] transition-colors"
              >
                <Link
                  to={`/${lang}/${card.slug}`}
                  className="flex flex-col justify-between h-full"
                >
                  <div>
                    <div className="w-11 h-11 rounded-xl bg-[var(--bg-secondary)] flex items-center justify-center text-[var(--accent-gold)] mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="text-xl font-semibold group-hover:text-[var(--accent-gold)] transition-colors">
                      {card.titles[lang]}
                    </h2>
                    <p className="mt-2 text-sm text-[var(--text-secondary)]">{card.descriptions[lang]}</p>
                  </div>
                  <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-gold)]">
                    <span>/{lang}/{card.slug}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </Link>
              </SpotlightCard>
            );
          })}
        </div>
      </main>
      </AuroraBackground>

      <Footer />
    </div>
  );
};

const ToolShellPage: React.FC<{ tool: 'pix' | 'media' | 'sticker' }> = ({ tool }) => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);

  const metaByTool: Record<'pix' | 'media' | 'sticker', {
    ogImage: string;
    h1s: Record<SupportedLang, string>;
    titles: Record<SupportedLang, string>;
    descriptions: Record<SupportedLang, string>;
  }> = {
    pix: {
      ogImage: 'https://labs.yesode.com/og-qr.png',
      h1s: {
        pt: 'Gerador de QR Code Pix Gratuito',
        en: 'Free Pix QR Code Generator',
        es: 'Generador de QR Code Pix Gratis',
      },
      titles: {
        pt: 'Gerador de QR Code Pix Gratuito | Yesode Labs',
        en: 'Free Pix QR Code Generator | Yesode Labs',
        es: 'Generador de QR Code Pix Gratis | Yesode Labs',
      },
      descriptions: {
        pt: 'Crie QR Codes Pix estáticos compatíveis com todos os bancos brasileiros sem cadastro.',
        en: 'Create EMV-compliant Brazilian Pix QR codes directly in your browser.',
        es: 'Crea códigos QR Pix estáticos compatibles con bancos brasileños sin registro.',
      },
    },
    media: {
      ogImage: 'https://labs.yesode.com/og-media.png',
      h1s: {
        pt: 'Media Downloader Online',
        en: 'Online Media Downloader',
        es: 'Descargador de Medios Online',
      },
      titles: {
        pt: 'Media Downloader Online | Yesode Labs',
        en: 'Online Media Downloader | Yesode Labs',
        es: 'Descargador de Medios Online | Yesode Labs',
      },
      descriptions: {
        pt: 'Analise e baixe vídeos ou áudios públicos em MP4 ou MP3 com rapidez.',
        en: 'Inspect and download public video or audio streams cleanly.',
        es: 'Analiza y descarga videos o audios públicos en MP4 o MP3.',
      },
    },
    sticker: {
      ogImage: 'https://labs.yesode.com/og-sticker.png',
      h1s: {
        pt: 'Criador de Figurinhas para WhatsApp',
        en: 'WhatsApp Sticker Maker',
        es: 'Creador de Stickers para WhatsApp',
      },
      titles: {
        pt: 'Criador de Figurinhas para WhatsApp | Yesode Labs',
        en: 'WhatsApp Sticker Maker | Yesode Labs',
        es: 'Creador de Stickers para WhatsApp | Yesode Labs',
      },
      descriptions: {
        pt: 'Transforme fotos e PNGs em figurinhas WebP 512x512 direto no navegador.',
        en: 'Convert images into 512x512 WebP WhatsApp stickers in your browser.',
        es: 'Convierte imágenes en stickers WebP 512x512 directo en tu navegador.',
      },
    },
  };

  const meta = metaByTool[tool];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={meta.titles[lang]}
        description={meta.descriptions[lang]}
        canonicalUrl={`https://labs.yesode.com/${lang}/${tool}`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={meta.ogImage}
        alternates={[
          { hreflang: 'pt-BR', href: `https://labs.yesode.com/pt/${tool}` },
          { hreflang: 'pt', href: `https://labs.yesode.com/pt/${tool}` },
          { hreflang: 'en', href: `https://labs.yesode.com/en/${tool}` },
          { hreflang: 'es', href: `https://labs.yesode.com/es/${tool}` },
          { hreflang: 'x-default', href: `https://labs.yesode.com/pt/${tool}` },
        ]}
      />
      <HeaderShell surface="labs" logoTo={`/${lang}`} logoTitle="Yesode Labs" />

      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full">
        <div className="mb-6">
          <Link
            to={`/${lang}`}
            className="text-sm font-medium text-[var(--accent-gold)] hover:underline"
          >
            ← Yesode Labs
          </Link>
          <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight">{meta.h1s[lang]}</h1>
        </div>
        {tool === 'pix' && <QrGeneratorWorkspace />}
        {tool === 'media' && <MediaDownloaderWorkspace />}
        {tool === 'sticker' && <WhatsAppStickerWorkspace />}
      </main>

      <Footer />
    </div>
  );
};

export const LabsRoutes: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    trackObservatoryPageview(location.pathname);
  }, [location.pathname]);

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/pt" replace />} />
      <Route
        path="/:lang"
        element={
          <LanguageSync>
            <LabsCatalogPage />
          </LanguageSync>
        }
      />
      <Route
        path="/:lang/pix"
        element={
          <LanguageSync>
            <ToolShellPage tool="pix" />
          </LanguageSync>
        }
      />
      <Route
        path="/:lang/media"
        element={
          <LanguageSync>
            <ToolShellPage tool="media" />
          </LanguageSync>
        }
      />
      <Route
        path="/:lang/sticker"
        element={
          <LanguageSync>
            <ToolShellPage tool="sticker" />
          </LanguageSync>
        }
      />
      <Route
        path="/:lang/observatory"
        element={
          <LanguageSync>
            <ObservatoryDemoPage />
          </LanguageSync>
        }
      />
      <Route path="*" element={<Navigate to="/pt" replace />} />
    </Routes>
  );
};
