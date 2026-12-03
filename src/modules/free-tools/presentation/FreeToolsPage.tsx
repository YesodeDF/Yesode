import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  Video,
  Smile,
  ShieldCheck,
  Sparkles,
  Terminal,
  HelpCircle,
  ListChecks,
  ArrowRight,
} from 'lucide-react';
import { QrGeneratorWorkspace } from '../qr-pix/presentation/components/QrGeneratorWorkspace.tsx';
import { MediaDownloaderWorkspace } from '../media-downloader/presentation/components/MediaDownloaderWorkspace.tsx';
import { WhatsAppStickerWorkspace } from '../whatsapp-sticker/presentation/components/WhatsAppStickerWorkspace.tsx';
import { SeoHead } from '@shared/components/SeoHead.tsx';
import {
  BASE_URL,
  getStrategicPath,
  getTabFromPathname,
  getToolAlternates,
  getToolPath,
  normalizeLang,
  type ToolTab,
} from '@modules/marketing/domain/SiteRoutes.ts';
import './FreeToolsPage.scss';

export type { ToolTab };

interface GuideStep {
  name: string;
  text: string;
}

interface GuideFaq {
  q: string;
  a: string;
}

export const FreeToolsPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { lang: rawLang } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const { t } = useTranslation();

  const activeTab: ToolTab = getTabFromPathname(location.pathname);
  const [prefilledVideoForSticker, setPrefilledVideoForSticker] = useState<string>('');

  const handleSendToSticker = (videoUrl: string) => {
    setPrefilledVideoForSticker(videoUrl);
    navigate(getToolPath(lang, 'sticker'));
  };

  const localeMap: Record<string, string> = {
    pt: 'pt_BR',
    en: 'en_US',
    es: 'es_ES',
  };

  const currencyMap: Record<string, string> = {
    pt: 'BRL',
    en: 'USD',
    es: 'USD',
  };

  const ogImageMap: Record<ToolTab, string> = {
    qr: `${BASE_URL}/og-qr.png`,
    media: `${BASE_URL}/og-media.png`,
    sticker: `${BASE_URL}/og-sticker.png`,
  };

  const isHub = location.pathname.replace(/\/+$/, '') === getToolPath(lang);
  const steps = t(`tools.guides.${activeTab}.steps`, { returnObjects: true }) as GuideStep[];
  const faqs = t(`tools.guides.${activeTab}.faqs`, { returnObjects: true }) as GuideFaq[];

  const canonical = `${BASE_URL}${isHub ? getToolPath(lang) : getToolPath(lang, activeTab)}`;
  const seoTitle = isHub ? t('tools.seo.hub_title') : t(`tools.seo.${activeTab}_title`);
  const seoDesc = isHub ? t('tools.seo.hub_desc') : t(`tools.seo.${activeTab}_desc`);
  const seoKeywords = isHub
    ? [
        ...(t('tools.seo.qr_keywords', { returnObjects: true }) as string[]),
        ...(t('tools.seo.media_keywords', { returnObjects: true }) as string[]),
        ...(t('tools.seo.sticker_keywords', { returnObjects: true }) as string[]),
      ]
    : (t(`tools.seo.${activeTab}_keywords`, { returnObjects: true }) as string[]);

  const breadcrumbItems = [
    {
      '@type': 'ListItem',
      position: 1,
      name: t('tools.seo.breadcrumb_home'),
      item: `${BASE_URL}/${lang}`,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: t('tools.seo.breadcrumb_tools'),
      item: `${BASE_URL}${getToolPath(lang)}`,
    },
  ];

  if (!isHub) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: t(`tools.tabs.${activeTab}_name`),
      item: canonical,
    });
  }

  const catalogTools: Array<{
    tab: ToolTab;
    icon: React.ReactNode;
    name: string;
    sub: string;
    desc: string;
  }> = [
    {
      tab: 'qr',
      icon: <QrCode size={20} />,
      name: t('tools.tabs.qr_name'),
      sub: t('tools.tabs.qr_sub'),
      desc: t('tools.hub_overview.qr_card_desc'),
    },
    {
      tab: 'media',
      icon: <Video size={20} />,
      name: t('tools.tabs.media_name'),
      sub: t('tools.tabs.media_sub'),
      desc: t('tools.hub_overview.media_card_desc'),
    },
    {
      tab: 'sticker',
      icon: <Smile size={20} />,
      name: t('tools.tabs.sticker_name'),
      sub: t('tools.tabs.sticker_sub'),
      desc: t('tools.hub_overview.sticker_card_desc'),
    },
  ];

  const jsonLd: Record<string, unknown>[] = isHub
    ? [
        {
          '@type': 'CollectionPage',
          name: seoTitle,
          description: seoDesc,
          url: canonical,
          inLanguage: lang,
          isPartOf: {
            '@id': `${BASE_URL}/#website`,
          },
        },
        {
          '@type': 'ItemList',
          itemListElement: catalogTools.map((tool, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: tool.name,
            url: `${BASE_URL}${getToolPath(lang, tool.tab)}`,
          })),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbItems,
        },
      ]
    : [
        {
          '@type': 'WebApplication',
          name: t(`tools.seo.${activeTab}_schema_name`),
          url: canonical,
          inLanguage: lang,
          applicationCategory: activeTab === 'qr' ? 'FinanceApplication' : 'MultimediaApplication',
          operatingSystem: 'All',
          provider: {
            '@id': `${BASE_URL}/#organization`,
          },
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: currencyMap[lang],
          },
          description: t(`tools.seo.${activeTab}_schema_desc`),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbItems,
        },
      ];

  if (!isHub && Array.isArray(steps) && steps.length > 0) {
    jsonLd.push({
      '@type': 'HowTo',
      name: seoTitle,
      description: seoDesc,
      inLanguage: lang,
      step: steps.map((s, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: s.name,
        text: s.text,
      })),
    });
  }

  return (
    <div className="ys-free-tools-page">
      <SeoHead
        title={seoTitle}
        description={seoDesc}
        canonicalUrl={canonical}
        keywords={Array.isArray(seoKeywords) ? seoKeywords : []}
        ogImage={isHub ? `${BASE_URL}/og-cover.png` : ogImageMap[activeTab]}
        locale={localeMap[lang]}
        lang={lang}
        alternates={isHub ? getToolAlternates() : getToolAlternates(activeTab)}
        jsonLd={jsonLd}
      />

      <div className="container">
        <div className="ys-tools-hero">
          <div className="ys-tools-badge">
            <Sparkles size={14} />
            <span>{t('tools.hero_badge')}</span>
          </div>
          {isHub ? (
            <>
              <h1 className="ys-tools-headline">
                {t('tools.hero_title_1')} <br />
                <span className="gradient-text-gold">{t('tools.hero_title_2')}</span>
              </h1>
              <p className="ys-tools-description">{t('tools.hero_desc')}</p>
            </>
          ) : (
            <>
              <h1 className="ys-tools-headline">{t(`tools.pages.${activeTab}.h1`)}</h1>
              <p className="ys-tools-description">{t(`tools.pages.${activeTab}.subtitle`)}</p>
            </>
          )}

          <div className="ys-tools-banner-desktop">
            <Terminal size={16} />
            <span>
              <strong>{t('tools.desktop_banner_strong')}</strong> {t('tools.desktop_banner_text')}
            </span>
          </div>
        </div>

        <nav className="ys-tools-nav-bar" aria-label={t('tools.seo.breadcrumb_tools')}>
          <Link
            to={getToolPath(lang, 'qr')}
            className={`ys-tool-tab ${!isHub && activeTab === 'qr' ? 'is-active' : ''}`}
          >
            <QrCode size={18} />
            <div className="ys-tool-tab-info">
              <span className="ys-tool-tab-name">{t('tools.tabs.qr_name')}</span>
              <span className="ys-tool-tab-sub">{t('tools.tabs.qr_sub')}</span>
            </div>
          </Link>

          <Link
            to={getToolPath(lang, 'media')}
            className={`ys-tool-tab ${!isHub && activeTab === 'media' ? 'is-active' : ''}`}
          >
            <Video size={18} />
            <div className="ys-tool-tab-info">
              <span className="ys-tool-tab-name">{t('tools.tabs.media_name')}</span>
              <span className="ys-tool-tab-sub">{t('tools.tabs.media_sub')}</span>
            </div>
          </Link>

          <Link
            to={getToolPath(lang, 'sticker')}
            className={`ys-tool-tab ${!isHub && activeTab === 'sticker' ? 'is-active' : ''}`}
          >
            <Smile size={18} />
            <div className="ys-tool-tab-info">
              <span className="ys-tool-tab-name">{t('tools.tabs.sticker_name')}</span>
              <span className="ys-tool-tab-sub">{t('tools.tabs.sticker_sub')}</span>
            </div>
          </Link>
        </nav>

        {isHub ? (
          <section className="ys-tools-hub-section" aria-label={t('tools.hub_overview.catalog_title')}>
            <div className="ys-tools-hub-head">
              <h2 className="ys-hub-heading">{t('tools.hub_overview.catalog_title')}</h2>
              <p className="ys-hub-subheading">{t('tools.hub_overview.catalog_desc')}</p>
            </div>
            <div className="ys-tools-hub-grid">
              {catalogTools.map((tool) => (
                <article key={tool.tab} className="ys-hub-card">
                  <div className="ys-hub-card-icon">{tool.icon}</div>
                  <h3 className="ys-hub-card-title">{tool.name}</h3>
                  <span className="ys-hub-card-sub">{tool.sub}</span>
                  <p className="ys-hub-card-desc">{tool.desc}</p>
                  <Link to={getToolPath(lang, tool.tab)} className="ys-hub-card-cta">
                    <span>{t('tools.hub_overview.open_tool')}</span>
                    <ArrowRight size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <>
            <div className="ys-tool-workspace-container">
              {activeTab === 'qr' && <QrGeneratorWorkspace />}
              {activeTab === 'media' && (
                <MediaDownloaderWorkspace onSendToStickerMaker={handleSendToSticker} />
              )}
              {activeTab === 'sticker' && (
                <WhatsAppStickerWorkspace initialVideoUrl={prefilledVideoForSticker} />
              )}
            </div>

            {Array.isArray(steps) && Array.isArray(faqs) && (
              <section className="ys-tools-seo-guides" aria-label={t('tools.guides.howto_title')}>
                <div className="ys-guide-panel">
                  <h2 className="ys-guide-heading">
                    <ListChecks size={18} />
                    <span>{t('tools.guides.howto_title')}</span>
                  </h2>
                  <ol className="ys-howto-list">
                    {steps.map((step, i) => (
                      <li key={i} className="ys-howto-item">
                        <strong>{step.name}</strong>
                        <p>{step.text}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="ys-guide-panel">
                  <h2 className="ys-guide-heading">
                    <HelpCircle size={18} />
                    <span>{t('tools.guides.faq_title')}</span>
                  </h2>
                  <div className="ys-faq-list">
                    {faqs.map((item, i) => (
                      <details key={i} className="ys-faq-item">
                        <summary>{item.q}</summary>
                        <p>{item.a}</p>
                      </details>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        <div className="ys-tools-trust-section">
          <div className="ys-trust-item">
            <ShieldCheck size={20} className="ys-trust-icon" />
            <div>
              <h2 className="ys-trust-title">{t('tools.trust.privacy_title')}</h2>
              <p>{t('tools.trust.privacy_desc')}</p>
            </div>
          </div>
          <div className="ys-trust-item">
            <Sparkles size={20} className="ys-trust-icon" />
            <div>
              <h2 className="ys-trust-title">{t('tools.trust.no_ads_title')}</h2>
              <p>{t('tools.trust.no_ads_desc')}</p>
            </div>
          </div>
        </div>

        <aside className="ys-tools-b2b-bridge" aria-label={t('tools.hub_overview.b2b_eyebrow')}>
          <div>
            <span className="ys-b2b-bridge-eyebrow">{t('tools.hub_overview.b2b_eyebrow')}</span>
            <h2 className="ys-b2b-bridge-title">{t('tools.hub_overview.b2b_title')}</h2>
            <p className="ys-b2b-bridge-desc">{t('tools.hub_overview.b2b_desc')}</p>
          </div>
          <div className="ys-b2b-bridge-actions">
            <Link to={getStrategicPath(lang, 'enterprise')} className="ys-b2b-bridge-link">
              <span>{t('tools.hub_overview.b2b_cta_enterprise')}</span>
              <ArrowRight size={15} />
            </Link>
            <Link to={getStrategicPath(lang, 'business')} className="ys-b2b-bridge-link">
              <span>{t('tools.hub_overview.b2b_cta_business')}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
};
