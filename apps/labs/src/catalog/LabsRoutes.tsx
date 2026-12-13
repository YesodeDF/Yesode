import React, { useEffect, useRef, useState } from 'react';
import { JsonFormatterPage } from '../json-formatter/presentation/JsonFormatterPage';
import { DeveloperToolPage } from '../developer-tools/presentation/DeveloperToolPage';
import { DEVELOPER_TOOL_SLUGS } from '../developer-tools/presentation/DeveloperToolsContent';
import { PRODUCT_DISCOVERY, PRODUCT_SLUGS, type ProductSlug } from './ProductDiscovery';
import { MEDIA_SEARCH_PAGES, MEDIA_SEARCH_SLUGS, getLabsPath, getLabsAlternates, LABS_BASE_URL, type MediaSearchSlug } from './LabsPublicRoutes';
import { Routes, Route, Navigate, Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Search, X } from 'lucide-react';
import { HeaderShell, Footer, SeoHead } from '@yesode/shared/ui';
import {
  getPublicHubTools,
  readStoredSlugs,
  recordRecentSlug,
  searchHubTools,
  toggleFavoriteSlug,
  type ToolCategory,
} from './ToolRegistry';
import { LabsHubCard } from './LabsHubCard';
import { EmptyState } from '../ui/LabsPrimitives';
import { QrGeneratorWorkspace } from '@/qr-pix/presentation/components/QrGeneratorWorkspace';
import { MediaDownloaderWorkspace } from '@/media-downloader/presentation/components/MediaDownloaderWorkspace';
import { WhatsAppStickerWorkspace } from '@/whatsapp-sticker/presentation/components/WhatsAppStickerWorkspace';
import { getLocaleCode, normalizeLang, type SupportedLang } from '@yesode/shared/i18n/routes';
import { trackEvent, trackObservatoryPageview } from '@yesode/shared/telemetry';
import { resolveMediaUrl } from '@yesode/shared/media';
import { ObservatoryDemoPage } from '../observatory-demo/ObservatoryDemoPage';
import { PublicSearchIntelligencePage } from '../search-intelligence/presentation/PublicSearchIntelligencePage';
import { IdempotencyLabPage } from '../engineering-labs/IdempotencyLabPage';
import { OutboxLabPage } from '../engineering-labs/OutboxLabPage';

const LABS_CARDS = getPublicHubTools();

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
  const searchRef = useRef<HTMLInputElement>(null);

  const headings: Record<SupportedLang, {
    seoTitle: string;
    seoDesc: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    clearSearch: string;
    featuredHeading: string;
    toolsHeading: string;
    favoritesHeading: string;
    recentsHeading: string;
    emptyTitle: string;
    emptyDesc: string;
    categories: Record<'all' | ToolCategory, string>;
  }> = {
    pt: {
      seoTitle: 'Yesode Labs — Ferramentas gratuitas online',
      seoDesc: 'Ferramentas gratuitas para verificar sites, auditar SEO/GEO, gerar códigos e trabalhar com dados.',
      title: 'O que você precisa fazer hoje?',
      subtitle: 'Ferramentas gratuitas, prontas para usar. Sem cadastro.',
      searchPlaceholder: 'Buscar ferramentas... (Ctrl+K)',
      clearSearch: 'Limpar busca',
      featuredHeading: 'Diagnósticos empresariais',
      toolsHeading: 'Todas as ferramentas',
      favoritesHeading: 'Favoritos',
      recentsHeading: 'Usadas recentemente',
      emptyTitle: 'Nenhuma ferramenta encontrada.',
      emptyDesc: 'Tente outro termo ou limpe os filtros para ver todo o catálogo.',
      categories: {
        all: 'Todas',
        business: 'Diagnósticos',
        development: 'Desenvolvimento',
        productivity: 'Produtividade',
        finance: 'Financeiro',
        media: 'Imagens e mídia',
      },
    },
    en: {
      seoTitle: 'Yesode Labs — Free online tools',
      seoDesc: 'Free tools to check websites, audit SEO/GEO, generate codes and work with data.',
      title: 'What do you need to do today?',
      subtitle: 'Free tools, ready to use. No sign-up.',
      searchPlaceholder: 'Search tools... (Ctrl+K)',
      clearSearch: 'Clear search',
      featuredHeading: 'Business diagnostics',
      toolsHeading: 'All tools',
      favoritesHeading: 'Favorites',
      recentsHeading: 'Recently used',
      emptyTitle: 'No tools found.',
      emptyDesc: 'Try another keyword or clear filters to browse all tools.',
      categories: {
        all: 'All',
        business: 'Diagnostics',
        development: 'Development',
        productivity: 'Productivity',
        finance: 'Finance',
        media: 'Images & Media',
      },
    },
    es: {
      seoTitle: 'Yesode Labs — Herramientas gratuitas online',
      seoDesc: 'Herramientas gratuitas para comprobar sitios, auditar SEO/GEO, generar códigos y trabajar con datos.',
      title: '¿Qué necesitas hacer hoy?',
      subtitle: 'Herramientas gratuitas, listas para usar. Sin registro.',
      searchPlaceholder: 'Buscar herramientas... (Ctrl+K)',
      clearSearch: 'Limpiar búsqueda',
      featuredHeading: 'Diagnósticos empresariales',
      toolsHeading: 'Todas las herramientas',
      favoritesHeading: 'Favoritos',
      recentsHeading: 'Usadas recientemente',
      emptyTitle: 'No se encontraron herramientas.',
      emptyDesc: 'Prueba otro término o limpia los filtros para ver todo el catálogo.',
      categories: {
        all: 'Todas',
        business: 'Diagnósticos',
        development: 'Desarrollo',
        productivity: 'Productividad',
        finance: 'Finanzas',
        media: 'Imágenes y medios',
      },
    },
  };

  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | ToolCategory>('all');
  const [favoriteSlugs, setFavoriteSlugs] = useState<string[]>(() => readStoredSlugs('favorites'));
  const [recentSlugs, setRecentSlugs] = useState<string[]>(() => readStoredSlugs('recent'));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const copy = headings[lang];
  const allPublic = getPublicHubTools();
  const searched = searchHubTools(allPublic, query, lang);
  const filtered = activeCategory === 'all' ? searched : searched.filter((t) => t.category === activeCategory);

  const featuredApps = filtered.filter((t) => t.featured);
  const utilityApps = filtered.filter((t) => !t.featured);
  const favoriteApps = allPublic.filter((t) => favoriteSlugs.includes(t.slug));
  const recentApps = recentSlugs
    .map((slug) => allPublic.find((t) => t.slug === slug))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const handleToggleFavorite = (slug: string) => {
    setFavoriteSlugs(toggleFavoriteSlug(slug));
  };

  const handleOpenTool = (slug: string) => {
    setRecentSlugs(recordRecentSlug(slug));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--labs-background)] text-[var(--labs-text-primary)]">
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

      <main id="main" className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full space-y-10">
        <div className="max-w-2xl">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{copy.title}</h1>
          <p className="mt-2.5 text-[var(--labs-text-secondary)]">{copy.subtitle}</p>

          <div className="relative mt-6">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--labs-text-secondary)]" aria-hidden="true" />
            <label htmlFor="labs-search" className="sr-only">
              {copy.searchPlaceholder}
            </label>
            <input
              ref={searchRef}
              id="labs-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full min-h-12 rounded-[var(--labs-radius-md)] border border-[var(--labs-border)] bg-[var(--labs-surface)] pl-10 pr-10 text-[var(--labs-text-primary)] placeholder:text-[var(--labs-text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--labs-brand)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={copy.clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--labs-text-secondary)] hover:text-[var(--labs-text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div role="tablist" aria-label={copy.toolsHeading} className="flex flex-wrap gap-2">
          {(['all', 'business', 'development', 'productivity', 'finance', 'media'] as const).map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[var(--labs-brand)] bg-[var(--labs-brand)] text-[#000022]'
                    : 'border-[var(--labs-border)] bg-[var(--labs-surface)] text-[var(--labs-text-secondary)] hover:text-[var(--labs-text-primary)]'
                }`}
              >
                {copy.categories[cat]}
              </button>
            );
          })}
        </div>

        {!query && activeCategory === 'all' && favoriteApps.length > 0 && (
          <section aria-label={copy.favoritesHeading}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--labs-text-secondary)]">
              {copy.favoritesHeading}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {favoriteApps.map((app) => (
                <LabsHubCard
                  key={`fav-${app.slug}`}
                  app={app}
                  lang={lang}
                  isFavorite
                  onToggleFavorite={handleToggleFavorite}
                  onOpenTool={handleOpenTool}
                />
              ))}
            </div>
          </section>
        )}

        {!query && activeCategory === 'all' && recentApps.length > 0 && (
          <section aria-label={copy.recentsHeading}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--labs-text-secondary)]">
              {copy.recentsHeading}
            </h2>
            <div className="flex flex-wrap gap-2">
              {recentApps.map((app) => (
                <Link
                  key={`recent-${app.slug}`}
                  to={`/${lang}/${app.slug}`}
                  onClick={() => handleOpenTool(app.slug)}
                  className="inline-flex items-center gap-2 rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-3 py-1.5 text-xs font-medium text-[var(--labs-text-primary)] hover:border-[var(--labs-brand)]"
                >
                  <span>{app.name[lang]}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--labs-text-secondary)]" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        )}

        {featuredApps.length > 0 && (
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--labs-text-secondary)]">
              {copy.featuredHeading}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {featuredApps.map((app) => (
                <LabsHubCard
                  key={app.slug}
                  app={app}
                  lang={lang}
                  isFavorite={favoriteSlugs.includes(app.slug)}
                  onToggleFavorite={handleToggleFavorite}
                  onOpenTool={handleOpenTool}
                />
              ))}
            </div>
          </section>
        )}

        {utilityApps.length > 0 && (
          <section>
            <h2 className="mb-4 text-xl font-semibold text-[var(--labs-text-primary)]">{copy.toolsHeading}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {utilityApps.map((app) => (
                <LabsHubCard
                  key={app.slug}
                  app={app}
                  lang={lang}
                  isFavorite={favoriteSlugs.includes(app.slug)}
                  onToggleFavorite={handleToggleFavorite}
                  onOpenTool={handleOpenTool}
                />
              ))}
            </div>
          </section>
        )}

        {filtered.length === 0 && (
          <EmptyState
            title={copy.emptyTitle}
            description={copy.emptyDesc}
            action={
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory('all');
                }}
                className="rounded-[var(--labs-radius-sm)] border border-[var(--labs-border)] bg-[var(--labs-surface)] px-4 py-2 text-sm font-semibold text-[var(--labs-text-primary)] hover:bg-[var(--labs-surface-muted)]"
              >
                {copy.clearSearch}
              </button>
            }
          />
        )}
      </main>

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
                {card.name[lang]}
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
      <Route path="/:lang/search-intelligence" element={<LanguageSync><PublicSearchIntelligencePage /></LanguageSync>} />
      {PRODUCT_SLUGS.filter((s) => s !== 'search-intelligence').map((slug) => (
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
