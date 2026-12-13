import React, { useEffect } from 'react';
import { JsonFormatterPage } from '../json-formatter/presentation/JsonFormatterPage';
import { JSON_FORMATTER_CONTENT } from '../json-formatter/presentation/JsonFormatterContent';
import { DeveloperToolPage } from '../developer-tools/presentation/DeveloperToolPage';
import { DEVELOPER_TOOLS_CONTENT, DEVELOPER_TOOL_SLUGS } from '../developer-tools/presentation/DeveloperToolsContent';
import { PRODUCT_DISCOVERY, PRODUCT_SLUGS, type ProductSlug } from './ProductDiscovery';
import { MEDIA_SEARCH_PAGES, MEDIA_SEARCH_SLUGS, getLabsPath, getLabsAlternates, LABS_BASE_URL, type MediaSearchSlug } from './LabsPublicRoutes';
import { Routes, Route, Navigate, Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, ArrowRight, ArrowUpRight, Layers, QrCode, ShieldCheck, Smile, Video } from 'lucide-react';
import { HeaderShell, Footer, SeoHead } from '@yesode/shared/ui';
import { AuroraBackground, BlurText, ShinyText, SpotlightCard } from '@yesode/shared/reactbits';
import { QrGeneratorWorkspace } from '@/qr-pix/presentation/components/QrGeneratorWorkspace';
import { MediaDownloaderWorkspace } from '@/media-downloader/presentation/components/MediaDownloaderWorkspace';
import { WhatsAppStickerWorkspace } from '@/whatsapp-sticker/presentation/components/WhatsAppStickerWorkspace';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { trackEvent, trackObservatoryPageview } from '@yesode/shared/telemetry';
import { resolveMediaUrl } from '@yesode/shared/media';
import { ObservatoryDemoPage } from '../observatory-demo/ObservatoryDemoPage';
import { IdempotencyLabPage } from '../engineering-labs/IdempotencyLabPage';
import { OutboxLabPage } from '../engineering-labs/OutboxLabPage';

const LABS_CARDS: Array<{
  slug: 'pix' | 'media' | 'sticker' | 'observatory' | 'idempotency' | 'outbox';
  category: 'engineering' | 'utility';
  icon: React.ComponentType<{ className?: string }>;
  titles: Record<SupportedLang, string>;
  descriptions: Record<SupportedLang, string>;
}> = [
  {
    slug: 'observatory',
    category: 'engineering',
    icon: Activity,
    titles: {
      pt: 'Observatory Live Demo',
      en: 'Observatory Live Demo',
      es: 'Observatory Live Demo',
    },
    descriptions: {
      pt: 'Verificação pontual de URL pública, quando habilitada, e simulação de incidentes no navegador.',
      en: 'Point-in-time public URL check, when enabled, and browser-based incident simulation.',
      es: 'Comprobación puntual de URL pública, cuando esté habilitada, y simulación de incidentes.',
    },
  },
  {
    slug: 'idempotency',
    category: 'engineering',
    icon: ShieldCheck,
    titles: {
      pt: 'Idempotency & Webhook Lab',
      en: 'Idempotency & Webhook Lab',
      es: 'Idempotency & Webhook Lab',
    },
    descriptions: {
      pt: 'Demonstração interativa de webhooks duplicados, Idempotency-Key, backoff exponencial e DLQ.',
      en: 'Interactive demonstration of duplicate webhooks, Idempotency-Key, exponential backoff, and DLQ.',
      es: 'Demostración interactiva de webhooks duplicados, Idempotency-Key, backoff exponencial y DLQ.',
    },
  },
  {
    slug: 'outbox',
    category: 'engineering',
    icon: Layers,
    titles: {
      pt: 'Unit of Work & Outbox Lab',
      en: 'Unit of Work & Outbox Lab',
      es: 'Unit of Work & Outbox Lab',
    },
    descriptions: {
      pt: 'Comparação visual entre falha parcial sem transação e atomicidade com Outbox Pattern.',
      en: 'Visual comparison between partial failure without transactions and atomic Outbox Pattern.',
      es: 'Comparación visual entre falla parcial sin transacción y atomicidad con Outbox Pattern.',
    },
  },
  {
    slug: 'pix',
    category: 'utility',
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
    category: 'utility',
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
    category: 'utility',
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

  const headings: Record<SupportedLang, {
    seoTitle: string;
    seoDesc: string;
    title: string;
    subtitle: string;
    ctaSite: string;
    sections: Array<{ title: string; body: string }>;
    engineeringHeading: string;
    engineeringBody: string;
    engineeringLinks: Array<{ label: string; href: string }>;
  }> = {
    pt: {
      seoTitle: 'Yesode Labs — Ferramentas Públicas e Demos',
      seoDesc: 'Utilitários gratuitos e demonstrações técnicas da Yesode: gerador de QR Code Pix, Media Downloader, Sticker Studio e Observatory Live Demo.',
      title: 'Yesode Labs — Ferramentas Públicas e Demos Interativas',
      subtitle: 'Utilitários de alta performance e demonstrações técnicas mantidos pela engenharia da Yesode sem necessidade de cadastro.',
      ctaSite: 'Conhecer a consultoria Yesode',
      sections: [
        {
          title: 'Propósito do Yesode Labs',
          body: 'O Yesode Labs reúne ferramentas públicas e sandboxes interativos criados pela nossa equipe de engenharia para resolver demandas cotidianas com rapidez e demonstrar padrões técnicos aplicados em produção. Cada utilitário é disponibilizado gratuitamente, sem pop-ups invasivos ou exigência de criação de conta.',
        },
        {
          title: 'Privacidade e Arquitetura de Processamento',
          body: 'Ferramentas como o Gerador de QR Code Pix EMV, o WhatsApp Sticker Studio e a simulação do Observatory executam no navegador. A verificação de URL do Observatory, quando habilitada, utiliza uma API separada e limitada. Já o Media Downloader realiza apenas consultas serverless temporárias para URLs públicas sem proteção DRM, sem armazenar histórico de links ou arquivos.',
        },
        {
          title: 'Limites Técnicos e Escopo de Uso',
          body: 'O gerador Pix produz payloads estáticos compatíveis com o manual EMV BR Code do Banco Central. O editor de figurinhas converte imagens localmente para WebP 512x512 com metadados compatíveis com WhatsApp. O downloader suporta exclusivamente mídias públicas acessíveis sem autenticação ou contorno de DRM, respeitando os termos das plataformas de origem.',
        },
      ],
      engineeringHeading: 'Da bancada de testes para sistemas corporativos críticos',
      engineeringBody: 'Enquanto o Yesode Labs oferece utilitários abertos ao público, a consultoria principal da Yesode atua na modernização incremental de sistemas legados, integração resiliente de ERPs e CRMs, software sob medida e observabilidade operacional para empresas.',
      engineeringLinks: [
        { label: 'Engenharia Enterprise', href: 'https://yesode.com/pt/enterprise' },
        { label: 'Modernização de Legados', href: 'https://yesode.com/pt/servicos/modernizacao-de-sistemas' },
        { label: 'Integração ERP e CRM', href: 'https://yesode.com/pt/servicos/integracao-erp-crm' },
      ],
    },
    en: {
      seoTitle: 'Yesode Labs — Free Tools & Interactive Demos',
      seoDesc: 'Public engineering utilities and interactive demos by Yesode: Pix QR Code generator, Media Downloader, Sticker Studio, and Observatory.',
      title: 'Yesode Labs — Public Tools & Interactive Demos',
      subtitle: 'High-performance engineering utilities and technical demonstrations maintained by Yesode without sign-up walls.',
      ctaSite: 'Visit Yesode Consulting',
      sections: [
        {
          title: 'Purpose of Yesode Labs',
          body: 'Yesode Labs brings together public developer utilities and interactive sandboxes built by our engineering team to solve practical day-to-day tasks while showcasing production-grade software craft. Every utility is free to use without intrusive pop-ups, mandatory accounts, or hidden paywalls.',
        },
        {
          title: 'Privacy & Processing Model',
          body: 'Browser-native tools such as the Pix EMV QR Code Generator, WhatsApp Sticker Studio, and Observatory Live Demo run 100% client-side in your browser, ensuring no Pix keys, images, or simulated telemetry records are persisted on Yesode servers. The Media Downloader executes stateless serverless metadata lookups solely for public, non-DRM URLs without retaining download histories.',
        },
        {
          title: 'Usage Boundaries & Specifications',
          body: 'The Pix utility outputs static QR payloads compliant with the Central Bank of Brazil EMV BR Code specification. The Sticker Studio exports 512x512 WebP images tailored for WhatsApp packs directly via Canvas APIs. The Media Downloader strictly processes publicly reachable links without DRM circumvention, respecting source platform policies.',
        },
      ],
      engineeringHeading: 'From public engineering utilities to mission-critical platforms',
      engineeringBody: 'Alongside these open utilities in Yesode Labs, Yesode partners with B2B organizations on incremental legacy modernization, idempotent ERP and CRM integration, custom operational software, and production observability.',
      engineeringLinks: [
        { label: 'Enterprise Engineering', href: 'https://yesode.com/en/enterprise' },
        { label: 'Legacy Modernization', href: 'https://yesode.com/en/services/legacy-modernization' },
        { label: 'ERP & CRM Integration', href: 'https://yesode.com/en/services/erp-crm-integration' },
      ],
    },
    es: {
      seoTitle: 'Yesode Labs — Herramientas Públicas y Demos',
      seoDesc: 'Utilidades públicas y demostraciones técnicas de Yesode: generador QR Pix, Media Downloader, Sticker Studio y Observatory Live Demo.',
      title: 'Yesode Labs — Herramientas Públicas y Demos Interactivas',
      subtitle: 'Utilidades de alto rendimiento y demostraciones técnicas mantenidas por la ingeniería de Yesode sin registro obligatorio.',
      ctaSite: 'Visitar Yesode Consultoría',
      sections: [
        {
          title: 'Propósito de Yesode Labs',
          body: 'Yesode Labs reúne herramientas públicas y sandboxes interactivos desarrollados por nuestro equipo de ingeniería para resolver tareas cotidianas con rapidez y mostrar estándares técnicos aplicados a producción. Todas las utilidades son gratuitas, sin ventanas intrusivas ni registro obligatorio.',
        },
        {
          title: 'Privacidad y Arquitectura de Procesamiento',
          body: 'Herramientas como el Generador QR Pix EMV, WhatsApp Sticker Studio y la simulación de Observatory se ejecutan en el navegador del usuario, sin enviar claves Pix, imágenes ni datos simulados a bases de datos de Yesode. Media Downloader realiza únicamente consultas serverless temporales sobre enlaces públicos sin DRM, sin almacenar historial ni archivos.',
        },
        {
          title: 'Límites Técnicos y Alcance de Uso',
          body: 'La utilidad Pix genera códigos estáticos compatibles con el estándar EMV BR Code del Banco Central de Brasil. Sticker Studio convierte imágenes localmente a WebP 512x512 con metadatos compatibles con WhatsApp. El descargador procesa exclusivamente URLs públicas accesibles sin eludir DRM ni controles de acceso.',
        },
      ],
      engineeringHeading: 'Del laboratorio de utilidades a sistemas corporativos críticos',
      engineeringBody: 'Mientras Yesode Labs ofrece utilidades abiertas al público, la consultoría principal de Yesode apoya a empresas en modernización incremental de sistemas legados, integración resiliente de ERP y CRM, software a medida y observabilidad operativa.',
      engineeringLinks: [
        { label: 'Ingeniería Enterprise', href: 'https://yesode.com/es/enterprise' },
        { label: 'Modernización de Legados', href: 'https://yesode.com/es/servicios/modernizacion-de-sistemas' },
        { label: 'Integración ERP y CRM', href: 'https://yesode.com/es/servicios/integracion-erp-crm' },
      ],
    },
  };

  const copy = headings[lang];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead
        title={copy.seoTitle}
        description={copy.seoDesc}
        canonicalUrl={`https://labs.yesode.com/${lang}`}
        lang={lang}
        locale={getLocaleCode(lang)}
        ogImage={resolveMediaUrl('labs/og-cover.webp')}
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

        <nav className="mb-10 flex flex-wrap gap-4" aria-label={lang === 'pt' ? 'Download de vídeos' : lang === 'es' ? 'Descarga de videos' : 'Video download tools'}>
          {MEDIA_SEARCH_SLUGS.map((slug) => (
            <Link key={slug} to={getLabsPath(lang, slug)} className="rounded-lg border border-[var(--border-subtle)] p-4 text-[var(--accent-gold)] hover:underline">
              {MEDIA_SEARCH_PAGES[slug].content[lang].heading}
            </Link>
          ))}
        </nav>
        <section className="mb-10 space-y-3">
          <h2 className="text-lg font-semibold">{lang === 'pt' ? 'Produtos em desenvolvimento' : lang === 'es' ? 'Productos en desarrollo' : 'Products in development'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {PRODUCT_SLUGS.map((slug) => (
              <Link key={slug} to={getLabsPath(lang, slug)} className="rounded-lg border border-[var(--border-subtle)] p-4 hover:underline">
                <h3 className="font-semibold">{PRODUCT_DISCOVERY[slug][lang].heading}</h3>
                <p className="text-sm text-[var(--text-secondary)]">{PRODUCT_DISCOVERY[slug][lang].description}</p>
              </Link>
            ))}
          </div>
        </section>
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link to={getLabsPath(lang, 'json-formatter')} className="rounded-lg border border-[var(--border-subtle)] p-4 hover:underline">
            <span className="font-semibold">{JSON_FORMATTER_CONTENT[lang].heading}</span>
            <p className="text-sm text-[var(--text-secondary)]">{JSON_FORMATTER_CONTENT[lang].description}</p>
          </Link>
          {DEVELOPER_TOOL_SLUGS.map((slug) => (
            <Link key={slug} to={getLabsPath(lang, slug)} className="rounded-lg border border-[var(--border-subtle)] p-4 hover:underline">
              <span className="font-semibold">{DEVELOPER_TOOLS_CONTENT[slug][lang].heading}</span>
              <p className="text-sm text-[var(--text-secondary)]">{DEVELOPER_TOOLS_CONTENT[slug][lang].description}</p>
            </Link>
          ))}
        </div>
        <div className="space-y-10">
          {(['engineering', 'utility'] as const).map((cat) => {
            const groupTitle =
              cat === 'engineering'
                ? lang === 'pt'
                  ? 'Laboratório de Engenharia (Enterprise & Arquitetura)'
                  : lang === 'en'
                    ? 'Engineering Lab (Enterprise & Architecture)'
                    : 'Laboratorio de Ingeniería (Enterprise y Arquitectura)'
                : lang === 'pt'
                  ? 'Utilitários Públicos'
                  : lang === 'en'
                    ? 'Public Utilities'
                    : 'Utilidades Públicas';
            const groupCards = LABS_CARDS.filter((c) => c.category === cat);
            return (
              <section key={cat}>
                <h2 className="text-lg font-semibold text-[var(--text-primary)] mb-4">{groupTitle}</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {groupCards.map((card) => {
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
                            <h3 className="text-xl font-semibold group-hover:text-[var(--accent-gold)] transition-colors">
                              {card.titles[lang]}
                            </h3>
                            <p className="mt-2 text-sm text-[var(--text-secondary)]">{card.descriptions[lang]}</p>
                          </div>
                          <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-gold)]">
                            <span>{card.titles[lang]}</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </Link>
                      </SpotlightCard>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <section className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6 border-t border-[var(--border-subtle)] pt-10">
          {copy.sections.map((section) => (
            <article
              key={section.title}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5"
            >
              <h2 className="text-base font-semibold mb-2">{section.title}</h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{section.body}</p>
            </article>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-6">
          <h2 className="text-lg font-semibold">{copy.engineeringHeading}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)] max-w-3xl">
            {copy.engineeringBody}
          </p>
          <div className="mt-4 flex flex-wrap gap-4">
            {copy.engineeringLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-gold)] hover:underline"
              >
                {item.label}
                <ArrowUpRight className="w-4 h-4" />
              </a>
            ))}
          </div>
        </section>
      </main>
      </AuroraBackground>

      <Footer surface="labs" />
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
      ogImage: resolveMediaUrl('labs/og-qr.webp'),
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
      ogImage: resolveMediaUrl('labs/og-media.webp'),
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
      ogImage: resolveMediaUrl('labs/og-sticker.webp'),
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
  const sectionLabels: Record<SupportedLang, {
    usage: string;
    capabilities: string;
    privacy: string;
    consulting: string;
  }> = {
    pt: {
      usage: 'Como utilizar',
      capabilities: 'Capacidades e limites',
      privacy: 'Privacidade dos dados',
      consulting: 'Engenharia e Arquitetura Yesode',
    },
    en: {
      usage: 'How to use',
      capabilities: 'Capabilities & limits',
      privacy: 'Data privacy',
      consulting: 'Yesode Engineering & Architecture',
    },
    es: {
      usage: 'Cómo utilizar',
      capabilities: 'Capacidades y límites',
      privacy: 'Privacidad de los datos',
      consulting: 'Ingeniería y Arquitectura Yesode',
    },
  };
  const labels = sectionLabels[lang];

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
            <h2 className="text-base font-semibold mb-2">{labels.usage}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.usage}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">{labels.capabilities}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.capabilities}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">{labels.privacy}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.privacy}</p>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
            <h2 className="text-base font-semibold mb-2">{info.faqQ}</h2>
            <p className="text-sm text-[var(--text-secondary)]">{info.faqA}</p>
          </div>
        </section>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            {LABS_CARDS.filter((c) => c.slug !== tool).map((card) => (
              <Link
                key={card.slug}
                to={`/${lang}/${card.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-1.5 text-[var(--accent-gold)] hover:border-[var(--accent-gold)]/50 transition-colors font-medium"
              >
                {card.titles[lang]}
              </Link>
            ))}
          </div>
          <a
            href={`https://yesode.com/${lang}`}
            onClick={() => trackEvent('cta_hero_secondary_click', { target: `labs_to_site_${tool}` })}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-gold)] hover:underline"
          >
            {labels.consulting}
            <ArrowUpRight className="w-4 h-4" />
          </a>
        </div>
      </main>

      <Footer surface="labs" />
    </div>
  );
};

const MediaSearchPage: React.FC<{ slug: MediaSearchSlug }> = ({ slug }) => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const page = MEDIA_SEARCH_PAGES[slug];
  const copy = page.content[lang];
  const canonical = LABS_BASE_URL + getLabsPath(lang, slug);
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead title={copy.title} description={copy.description} canonicalUrl={canonical}
        lang={lang} locale={getLocaleCode(lang)} ogImage={resolveMediaUrl('labs/og-media.webp')}
        alternates={getLabsAlternates(slug)} />
      <HeaderShell surface="labs" logoTo={getLabsPath(lang)} logoTitle="Yesode Labs" />
      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 max-w-6xl mx-auto w-full">
        <Link to={getLabsPath(lang)} className="text-sm font-medium text-[var(--accent-gold)]">← Yesode Labs</Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">{copy.heading}</h1>
        <p className="mt-3 mb-6 text-[var(--text-secondary)]">{copy.description}</p>
        <p className="mb-4 text-sm text-[var(--text-secondary)]">{copy.instructions}</p>
        <MediaDownloaderWorkspace expectedPlatform={page.platform} wrongPlatformMessage={copy.wrongPlatform} />
        <section className="mt-10 space-y-4 text-[var(--text-secondary)]">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">{lang === 'pt' ? 'Permissões e alternativas oficiais' : lang === 'es' ? 'Permisos y alternativas oficiales' : 'Permissions and official alternatives'}</h2>
          <p>{copy.limitations}</p>
          <p>{copy.alternative}</p>
          <nav aria-label={lang === 'pt' ? 'Ferramentas relacionadas' : lang === 'es' ? 'Herramientas relacionadas' : 'Related tools'} className="flex flex-wrap gap-4">
            {MEDIA_SEARCH_SLUGS.filter((item) => item !== slug).map((item) => (
              <Link key={item} to={getLabsPath(lang, item)} className="text-[var(--accent-gold)] underline">{MEDIA_SEARCH_PAGES[item].content[lang].heading}</Link>
            ))}
            <Link to={getLabsPath(lang, 'media')} className="text-[var(--accent-gold)] underline">{lang === 'pt' ? 'Outras plataformas' : lang === 'es' ? 'Otras plataformas' : 'Other platforms'}</Link>
          </nav>
        </section>
      </main>
      <Footer surface="labs" />
    </div>
  );
};

const ProductDiscoveryPage: React.FC<{ slug: ProductSlug }> = ({ slug }) => {
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const copy = PRODUCT_DISCOVERY[slug][lang];
  const demoAvailable = slug === 'fluxo' && import.meta.env.VITE_FLUXO_DEMO_ENABLED === '1';
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <SeoHead title={copy.title} description={copy.description} canonicalUrl={LABS_BASE_URL + getLabsPath(lang, slug)}
        lang={lang} locale={getLocaleCode(lang)} ogImage={resolveMediaUrl('labs/og-cover.webp')} alternates={getLabsAlternates(slug)} />
      <HeaderShell surface="labs" logoTo={getLabsPath(lang)} logoTitle="Yesode Labs" />
      <main id="main" className="flex-1 pt-28 pb-16 px-4 sm:px-6 max-w-4xl mx-auto w-full space-y-5">
        <Link to={getLabsPath(lang)} className="text-[var(--accent-gold)] underline">Yesode Labs</Link>
        <h1 className="text-3xl font-bold tracking-tight">{copy.heading}</h1>
        <p className="text-lg">{copy.description}</p>
        <p className="text-[var(--text-secondary)]">{copy.detail}</p>
        <p className="text-sm text-[var(--text-secondary)]">{copy.availability}</p>
        <div className="flex flex-wrap gap-4">
          {demoAvailable && <a className="text-[var(--accent-gold)] underline" href="https://fluxo.yesode.com/demo">{lang === 'pt' ? 'Abrir demonstração' : lang === 'es' ? 'Abrir demostración' : 'Open demo'}</a>}
          <a className="text-[var(--accent-gold)] underline" href={`https://yesode.com/${lang}#contact`}>{lang === 'pt' ? 'Conversar com a Yesode' : lang === 'es' ? 'Contactar con Yesode' : 'Contact Yesode'}</a>
        </div>
      </main>
      <Footer surface="labs" />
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
      <Route
        path="/:lang/idempotency"
        element={
          <LanguageSync>
            <IdempotencyLabPage />
          </LanguageSync>
        }
      />
      <Route
        path="/:lang/outbox"
        element={
          <LanguageSync>
            <OutboxLabPage />
          </LanguageSync>
        }
      />
      {MEDIA_SEARCH_SLUGS.map((slug) => (
        <Route key={slug} path={`/:lang/${slug}`} element={<LanguageSync><MediaSearchPage slug={slug} /></LanguageSync>} />
      ))}
      {PRODUCT_SLUGS.map((slug) => (
        <Route key={slug} path={`/:lang/${slug}`} element={<LanguageSync><ProductDiscoveryPage slug={slug} /></LanguageSync>} />
      ))}
      <Route path="/:lang/json-formatter" element={<LanguageSync><JsonFormatterPage /></LanguageSync>} />
      {DEVELOPER_TOOL_SLUGS.map((slug) => (
        <Route key={slug} path={`/:lang/${slug}`} element={<LanguageSync><DeveloperToolPage slug={slug} /></LanguageSync>} />
      ))}
      <Route path="*" element={<Navigate to="/pt" replace />} />
    </Routes>
  );
};
