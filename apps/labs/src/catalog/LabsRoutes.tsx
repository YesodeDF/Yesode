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
import { trackEvent, trackObservatoryPageview } from '@yesode/shared/telemetry';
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

  const softwareAppSchema = {
    '@type': 'SoftwareApplication',
    name: meta.h1s[lang],
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web Browser',
    url: `https://labs.yesode.com/${lang}/${tool}`,
    description: meta.descriptions[lang],
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'BRL',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Yesode',
      url: 'https://yesode.com',
    },
  };

  const toolDetails: Record<'pix' | 'media' | 'sticker', {
    usage: string;
    capabilities: string;
    privacy: string;
    faqQ: string;
    faqA: string;
  }> = {
    pix: {
      usage:
        lang === 'en'
          ? 'Enter your Pix key, recipient name, city, and optional amount to generate an EMV-compliant QR code and copy-paste payload.'
          : lang === 'es'
            ? 'Ingresa tu clave Pix, nombre, ciudad y valor opcional para generar un QR EMV estático y el código copia y pega.'
            : 'Informe sua chave Pix (CPF/CNPJ, e-mail, telefone ou aleatória), nome do recebedor, cidade e valor opcional para gerar o QR Code EMV BACEN e o código copia e cola.',
      capabilities:
        lang === 'en'
          ? 'Static EMV BR Code standard, PNG export, and instant copy-paste payload.'
          : lang === 'es'
            ? 'Estándar EMV BR Code estático, exportación PNG y código copia y pega.'
            : 'Padrão oficial EMV BR Code estático, download em PNG de alta nitidez e validação automática de campos.',
      privacy:
        lang === 'en'
          ? '100% client-side in your browser. No Pix keys or amounts are stored on Yesode servers.'
          : lang === 'es'
            ? 'Procesado 100% en tu navegador. Ninguna clave o valor se guarda en servidores.'
            : 'Processamento 100% local no navegador. Nenhuma chave Pix, nome ou valor é enviado ou armazenado em servidor.',
      faqQ:
        lang === 'en'
          ? 'Does this Pix QR Code work with all Brazilian banks?'
          : lang === 'es'
            ? '¿Funciona este QR Pix en todos los bancos brasileños?'
            : 'O QR Code gerado funciona em qualquer banco brasileiro?',
      faqA:
        lang === 'en'
          ? 'Yes, it follows the official BACEN EMV specification.'
          : lang === 'es'
            ? 'Sí, sigue la especificación oficial EMV del Banco Central de Brasil.'
            : 'Sim. O payload segue exatamente o manual de padrões EMV do Banco Central do Brasil.',
    },
    media: {
      usage:
        lang === 'en'
          ? 'Paste a public media URL to inspect available streams, resolutions, and download audio or video.'
          : lang === 'es'
            ? 'Pega una URL pública para inspeccionar formatos disponibles y descargar audio o video.'
            : 'Cole a URL pública do vídeo para inspecionar os formatos disponíveis (MP4/WebM/áudio) e iniciar o download com segurança.',
      capabilities:
        lang === 'en'
          ? 'Metadata inspection, format selection, and public stream download.'
          : lang === 'es'
            ? 'Inspección de metadatos, selección de formato y descarga de streams públicos.'
            : 'Leitura de metadados, escolha de resolução/codec e suporte apenas a conteúdos públicos autorizados.',
      privacy:
        lang === 'en'
          ? 'Temporary metadata lookup only; no user media history is persisted.'
          : lang === 'es'
            ? 'Consulta temporal sin historial persistido.'
            : 'Consulta temporária de metadados sem guardar histórico de URLs ou arquivos do usuário.',
      faqQ:
        lang === 'en'
          ? 'Are private or DRM-protected videos supported?'
          : lang === 'es'
            ? '¿Se admiten videos privados o con DRM?'
            : 'Vídeos privados ou protegidos por DRM funcionam?',
      faqA:
        lang === 'en'
          ? 'No. Only publicly accessible URLs without DRM are supported.'
          : lang === 'es'
            ? 'No. Solo se admiten enlaces públicos sin DRM.'
            : 'Não. A ferramenta processa exclusivamente URLs públicas e sem proteção DRM, respeitando os termos das plataformas.',
    },
    sticker: {
      usage:
        lang === 'en'
          ? 'Upload a PNG, JPG, or WebP image, crop or adjust transparency, and export a 512x512 WebP WhatsApp sticker.'
          : lang === 'es'
            ? 'Sube una imagen PNG, JPG o WebP y expórtala en formato WebP 512x512 para WhatsApp.'
            : 'Envie uma imagem PNG, JPG ou WebP, ajuste o enquadramento e baixe o arquivo WebP 512x512 pronto para importar no WhatsApp.',
      capabilities:
        lang === 'en'
          ? 'Automatic 512x512 WebP sizing, EXIF sticker metadata, and instant browser export.'
          : lang === 'es'
            ? 'Redimensión automática a WebP 512x512 con metadatos EXIF.'
            : 'Redimensionamento automático 512x512 WebP, metadados EXIF compatíveis com WhatsApp e exportação instantânea.',
      privacy:
        lang === 'en'
          ? '100% client-side canvas conversion; images never leave your device.'
          : lang === 'es'
            ? 'Conversión 100% local en el navegador.'
            : 'Conversão executada integralmente no seu navegador via Canvas/WebP; suas imagens não são enviadas para servidores.',
      faqQ:
        lang === 'en'
          ? 'What is the maximum file size for WhatsApp stickers?'
          : lang === 'es'
            ? '¿Cuál es el tamaño máximo para stickers de WhatsApp?'
            : 'Qual o padrão exigido pelo WhatsApp para figurinhas?',
      faqA:
        lang === 'en'
          ? 'Static stickers must be 512x512 WebP under 100 KB.'
          : lang === 'es'
            ? 'Los stickers estáticos deben medir 512x512 px en WebP.'
            : 'Figurinhas estáticas devem ter exatamente 512x512 pixels em formato WebP.',
    },
  };
  const info = toolDetails[tool];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={meta.titles[lang]}
        description={meta.descriptions[lang]}
        canonicalUrl={`https://labs.yesode.com/${lang}/${tool}`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={meta.ogImage}
        jsonLd={[softwareAppSchema]}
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
          <p className="mt-2 text-sm sm:text-base text-[var(--text-secondary)] max-w-2xl">
            {meta.descriptions[lang]}
          </p>
        </div>
        {tool === 'pix' && <QrGeneratorWorkspace />}
        {tool === 'media' && <MediaDownloaderWorkspace />}
        {tool === 'sticker' && <WhatsAppStickerWorkspace />}

        <section className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[var(--border-subtle)] pt-10">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">Como utilizar</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.usage}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">Capacidades e limites</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.capabilities}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">Privacidade dos dados</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.privacy}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">{info.faqQ}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.faqA}</p>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
          <div className="flex flex-wrap gap-3 text-sm">
            {(['pix', 'media', 'sticker', 'observatory'] as const)
              .filter((s) => s !== tool)
              .map((s) => (
                <Link
                  key={s}
                  to={`/${lang}/${s}`}
                  className="text-[var(--accent-gold)] hover:underline font-medium"
                >
                  /{lang}/{s}
                </Link>
              ))}
          </div>
          <a
            href={`https://yesode.com/${lang}`}
            onClick={() => trackEvent('cta_hero_secondary_click', { target: `labs_to_site_${tool}` })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-gold)] hover:underline"
          >
            Engenharia e Arquitetura Yesode
            <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>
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
