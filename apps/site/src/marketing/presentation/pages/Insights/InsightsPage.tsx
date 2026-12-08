import React from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, UserCheck } from 'lucide-react';
import { SeoHead, getFounderPersonSchema, type FounderKey } from '@yesode/shared/ui';
import { LeadCaptureSection } from '@/leads/presentation/LeadCaptureSection.tsx';
import {
  ALL_INSIGHT_SLUGS,
  BASE_URL,
  getInsightAlternates,
  getInsightFromPathname,
  getInsightPath,
  getLocaleCode,
  getServicePath,
  getStrategicPath,
  normalizeLang,
  type InsightSlug,
  type ServiceSlug,
} from '@yesode/shared/i18n/routes';
import '../StrategicPages.scss';

const ARTICLE_AUTHOR_MAP: Record<InsightSlug, { author: FounderKey; published: string; modified: string }> = {
  'custom-architecture': { author: 'filipe', published: '2026-10-15', modified: '2026-12-08' },
  'legacy-modernization': { author: 'filipe', published: '2026-10-22', modified: '2026-12-08' },
  'automation-roi': { author: 'davi', published: '2026-11-03', modified: '2026-12-08' },
  'erp-crm-integration': { author: 'filipe', published: '2026-11-12', modified: '2026-12-08' },
  'applied-ai-roi': { author: 'davi', published: '2026-11-24', modified: '2026-12-08' },
  'engineering-vs-software-house': { author: 'davi', published: '2026-12-08', modified: '2026-12-08' },
  'dora-observability-practice': { author: 'filipe', published: '2026-12-08', modified: '2026-12-08' },
};

export const InsightsPage: React.FC<{ insightSlug?: InsightSlug }> = ({ insightSlug }) => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const location = useLocation();
  const lang = normalizeLang(rawLang);

  const resolvedSlug = insightSlug ?? getInsightFromPathname(location.pathname);
  const isHub = !resolvedSlug;

  if (isHub) {
    const canonical = `${BASE_URL}${getInsightPath(lang)}`;
    const jsonLd: Record<string, unknown>[] = [
      {
        '@type': 'CollectionPage',
        name: t('insights_page.seo_title'),
        description: t('insights_page.seo_desc'),
        url: canonical,
        inLanguage: lang,
        isPartOf: {
          '@id': `${BASE_URL}/#website`,
        },
      },
      {
        '@type': 'ItemList',
        itemListElement: ALL_INSIGHT_SLUGS.map((slug, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: t(`insights_page.articles.${slug}.h1`),
          url: `${BASE_URL}${getInsightPath(lang, slug)}`,
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: t('tools.seo.breadcrumb_home'),
            item: `${BASE_URL}/${lang}`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: t('insights_page.breadcrumb'),
            item: canonical,
          },
        ],
      },
    ];

    return (
      <div className="ys-strategic-page">
        <SeoHead
          title={t('insights_page.seo_title')}
          description={t('insights_page.seo_desc')}
          canonicalUrl={canonical}
          locale={getLocaleCode(lang)}
          lang={lang}
          alternates={getInsightAlternates()}
          jsonLd={jsonLd}
        />

        <div className="container">
          <nav className="ys-strategic-breadcrumb" aria-label="Breadcrumb">
            <Link to={`/${lang}`}>
              <ArrowLeft size={14} />
              <span>{t('tools.seo.breadcrumb_home')}</span>
            </Link>
            <span>/</span>
            <span className="ys-breadcrumb-current">{t('insights_page.breadcrumb')}</span>
          </nav>

          <header className="ys-strategic-hero">
            <div className="ys-strategic-badge">
              <BookOpen size={14} />
              <span>{t('insights_page.badge')}</span>
            </div>
            <h1 className="ys-strategic-title">{t('insights_page.h1')}</h1>
            <p className="ys-strategic-subtitle">{t('insights_page.subtitle')}</p>
            <div className="ys-strategic-actions">
              <Link to={getStrategicPath(lang, 'cases')} className="ys-strategic-btn-secondary">
                <span>{t('header.nav_cases')}</span>
                <ArrowRight size={15} />
              </Link>
              <Link to={getStrategicPath(lang, 'enterprise')} className="ys-strategic-btn-secondary">
                <span>{t('header.nav_enterprise')}</span>
                <ArrowRight size={15} />
              </Link>
            </div>
          </header>

          <section className="ys-strategic-section">
            <div className="ys-strategic-section-head">
              <span className="ys-eyebrow">{t('cases_page.insights_eyebrow')}</span>
              <h2 className="ys-strategic-section-title">{t('cases_page.insights_title')}</h2>
            </div>
            <div className="ys-insights-grid">
              {ALL_INSIGHT_SLUGS.map((slug) => {
                const key = `insights_page.articles.${slug}`;
                return (
                  <article key={slug} className="ys-insight-card">
                    <div className="ys-insight-meta">
                      <span>{t(`${key}.category`)}</span>
                      <span>{t(`${key}.readTime`)}</span>
                    </div>
                    <h3>{t(`${key}.h1`)}</h3>
                    <p>{t(`${key}.subtitle`)}</p>
                    <div style={{ marginTop: '1rem' }}>
                      <Link to={getInsightPath(lang, slug)} className="ys-strategic-btn-secondary">
                        <span>{t('insights_page.read_article')}</span>
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        <LeadCaptureSection />
      </div>
    );
  }

  const keyPrefix = `insights_page.articles.${resolvedSlug}`;
  const canonical = `${BASE_URL}${getInsightPath(lang, resolvedSlug)}`;
  const contextParagraphs = t(`${keyPrefix}.context`, { returnObjects: true }) as string[];
  const criteriaItems = t(`${keyPrefix}.criteria`, { returnObjects: true }) as string[];
  const architectureItems = t(`${keyPrefix}.architecture`, { returnObjects: true }) as string[];
  const checklistItems = t(`${keyPrefix}.checklist`, { returnObjects: true }) as string[];
  const keywords = t(`${keyPrefix}.keywords`, { returnObjects: true }) as string[];
  const relatedService = t(`${keyPrefix}.related_service`) as ServiceSlug;
  const meta = ARTICLE_AUTHOR_MAP[resolvedSlug];
  const authorSchema = getFounderPersonSchema(meta.author, lang);

  const jsonLd: Record<string, unknown>[] = [
    {
      '@type': 'TechArticle',
      headline: t(`${keyPrefix}.h1`),
      description: t(`${keyPrefix}.seo_desc`),
      url: canonical,
      inLanguage: lang,
      datePublished: meta.published,
      dateModified: meta.modified,
      author: authorSchema,
      publisher: {
        '@id': `${BASE_URL}/#organization`,
      },
      mainEntityOfPage: canonical,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: t('tools.seo.breadcrumb_home'),
          item: `${BASE_URL}/${lang}`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: t('insights_page.breadcrumb'),
          item: `${BASE_URL}${getInsightPath(lang)}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: t(`${keyPrefix}.h1`),
          item: canonical,
        },
      ],
    },
  ];

  return (
    <div className="ys-strategic-page">
      <SeoHead
        title={t(`${keyPrefix}.seo_title`)}
        description={t(`${keyPrefix}.seo_desc`)}
        canonicalUrl={canonical}
        keywords={Array.isArray(keywords) ? keywords : []}
        locale={getLocaleCode(lang)}
        lang={lang}
        alternates={getInsightAlternates(resolvedSlug)}
        jsonLd={jsonLd}
      />

      <div className="container">
        <nav className="ys-strategic-breadcrumb" aria-label="Breadcrumb">
          <Link to={`/${lang}`}>
            <ArrowLeft size={14} />
            <span>{t('tools.seo.breadcrumb_home')}</span>
          </Link>
          <span>/</span>
          <Link to={getInsightPath(lang)}>{t('insights_page.breadcrumb')}</Link>
          <span>/</span>
          <span className="ys-breadcrumb-current">{t(`${keyPrefix}.category`)}</span>
        </nav>

        <header className="ys-strategic-hero">
          <div className="ys-strategic-badge">
            <BookOpen size={14} />
            <span>{`${t(`${keyPrefix}.category`)} · ${t(`${keyPrefix}.readTime`)}`}</span>
          </div>
          <h1 className="ys-strategic-title">{t(`${keyPrefix}.h1`)}</h1>
          <p className="ys-strategic-subtitle">{t(`${keyPrefix}.subtitle`)}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', marginTop: '1.1rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            <Link
              to={getStrategicPath(lang, 'about')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--headings)', fontWeight: 600, textDecoration: 'none' }}
            >
              <UserCheck size={15} />
              <span>{String(authorSchema.name)}</span>
            </Link>
            <span>·</span>
            <span>{String(authorSchema.jobTitle)}</span>
            <span>·</span>
            <span>{`${meta.published} (${lang === 'pt' ? 'Atualizado' : lang === 'es' ? 'Actualizado' : 'Updated'}: ${meta.modified})`}</span>
          </div>
        </header>

        <section className="ys-strategic-section">
          <div className="ys-services-grid">
            <article className="ys-service-card">
              <h2 className="ys-service-title">{t('insights_page.labels.context')}</h2>
              {Array.isArray(contextParagraphs) &&
                contextParagraphs.map((p, idx) => (
                  <p key={idx} className="ys-service-desc">
                    {p}
                  </p>
                ))}
            </article>

            <article className="ys-service-card">
              <h2 className="ys-service-title">{t('insights_page.labels.criteria')}</h2>
              <ul className="ys-service-deliverables">
                {Array.isArray(criteriaItems) &&
                  criteriaItems.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>

            <article className="ys-service-card">
              <h2 className="ys-service-title">{t('insights_page.labels.architecture')}</h2>
              <ul className="ys-service-deliverables">
                {Array.isArray(architectureItems) &&
                  architectureItems.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>

            <article className="ys-service-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <CheckCircle2 size={18} />
                <h2 className="ys-service-title" style={{ margin: 0 }}>
                  {t('insights_page.labels.checklist')}
                </h2>
              </div>
              <ul className="ys-service-deliverables">
                {Array.isArray(checklistItems) &&
                  checklistItems.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>
          </div>
        </section>

        <section className="ys-strategic-section">
          <div className="ys-strategic-section-head">
            <h2 className="ys-strategic-section-title">{t('insights_page.related_service_title')}</h2>
          </div>
          <div className="ys-strategic-actions">
            <Link to={getServicePath(lang, relatedService)} className="ys-strategic-btn-primary">
              <span>{t(`service_pages.${relatedService}.breadcrumb`)}</span>
              <ArrowRight size={16} />
            </Link>
            <Link to={getInsightPath(lang)} className="ys-strategic-btn-secondary">
              <ArrowLeft size={15} />
              <span>{t('insights_page.back_to_insights')}</span>
            </Link>
            <Link to={getStrategicPath(lang, 'cases')} className="ys-strategic-btn-secondary">
              <span>{t('header.nav_cases')}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      </div>

      <LeadCaptureSection />
    </div>
  );
};
