import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, ExternalLink, FileCode2 } from 'lucide-react';
import { SeoHead } from '@yesode/shared/seo-head';
import { Badge, Button, MediaReveal, type MediaView } from '@/design-system';
import { LeadCaptureSection } from '@/leads/presentation/LeadCaptureSection.tsx';
import { scrollToSection, trackEvent } from '@yesode/shared/telemetry';
import {
  ALL_INSIGHT_SLUGS,
  BASE_URL,
  getInsightPath,
  getLocaleCode,
  getStrategicAlternates,
  getStrategicPath,
  normalizeLang,
} from '@yesode/shared/i18n/routes';
import '../../components/Cases/Cases.css';
import '../StrategicPages.css';

interface CaseStudyDetail {
  id: string;
  industry: string;
  period: string;
  title: string;
  kpiValue: string;
  kpiLabel: string;
  problem: string;
  baseline: string;
  solution: string;
  measurement: string;
  stack: string[];
}

interface TechnicalInsight {
  category: string;
  readTime: string;
  title: string;
  summary: string;
  takeaway: string;
}

export const CasesPage: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const canonical = `${BASE_URL}${getStrategicPath(lang, 'cases')}`;

  useEffect(() => {
    trackEvent('case_study_view', { case_id: 'cases_hub', language: lang });
  }, [lang]);

  const studies = t('cases_page.studies', { returnObjects: true }) as CaseStudyDetail[];
  const insights = t('cases_page.insights', { returnObjects: true }) as TechnicalInsight[];
  const keywords = t('cases_page.seo_keywords', { returnObjects: true }) as string[];
  const movenSteps = t('visual_v2.moven.steps', { returnObjects: true }) as Array<{
    label: string;
    text: string;
  }>;
  const movenStack = t('visual_v2.moven.stack', { returnObjects: true }) as string[];
  const movenViews: MediaView[] = [
    {
      id: 'hero',
      label: t('visual_v2.moven.view_hero'),
      src: '/cases/moven-hero.webp',
      fallbackSrc: '/cases/moven.png',
      alt: 'MOVEN — Plataforma digital responsiva em produção',
      width: 1024,
      height: 486,
    },
    {
      id: 'devices',
      label: t('visual_v2.moven.view_devices'),
      src: '/cases/moven-devices.webp',
      fallbackSrc: '/cases/moven.png',
      alt: 'MOVEN — Experiência desktop e mobile',
      width: 1024,
      height: 532,
    },
    {
      id: 'board',
      label: t('visual_v2.moven.view_board'),
      src: '/cases/moven-full.webp',
      fallbackSrc: '/cases/moven.png',
      alt: 'MOVEN — Prancha completa do projeto digital',
      width: 1024,
      height: 1536,
      scrollable: true,
    },
  ];

  const jsonLd: Record<string, any>[] = [
    {
      '@type': 'CollectionPage',
      '@id': `${canonical}#collection`,
      name: t('cases_page.seo_title'),
      url: canonical,
      inLanguage: lang,
      description: t('cases_page.seo_desc'),
      publisher: {
        '@id': `${BASE_URL}/#organization`,
      },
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
          name: t('header.nav_cases'),
          item: canonical,
        },
      ],
    },
  ];

  if (Array.isArray(studies)) {
    studies.forEach((cs) => {
      jsonLd.push({
        '@type': 'TechArticle',
        headline: `${cs.industry}: ${cs.title} (${cs.kpiValue} ${cs.kpiLabel})`,
        description: `${cs.problem} ${cs.solution} ${cs.measurement}`,
        author: {
          '@id': `${BASE_URL}/#organization`,
        },
        publisher: {
          '@id': `${BASE_URL}/#organization`,
        },
        inLanguage: lang,
        url: `${canonical}#${cs.id}`,
      });
    });
  }

  if (Array.isArray(insights)) {
    insights.forEach((art, idx) => {
      jsonLd.push({
        '@type': 'Article',
        headline: art.title,
        description: `${art.summary} ${art.takeaway}`,
        author: {
          '@id': `${BASE_URL}/#organization`,
        },
        publisher: {
          '@id': `${BASE_URL}/#organization`,
        },
        inLanguage: lang,
        url: `${canonical}#insight-${idx + 1}`,
      });
    });
  }

  return (
    <div className="ys-strategic-page">
      <SeoHead
        title={t('cases_page.seo_title')}
        description={t('cases_page.seo_desc')}
        canonicalUrl={canonical}
        keywords={Array.isArray(keywords) ? keywords : []}
        locale={getLocaleCode(lang)}
        lang={lang}
        alternates={getStrategicAlternates('cases')}
        jsonLd={jsonLd}
      />

      <div className="container ys-strategic-inner">
        <nav className="ys-strategic-breadcrumb" aria-label="Breadcrumb">
          <Link to={`/${lang}`}>
            <ArrowLeft size={14} />
            <span>{t('tools.seo.breadcrumb_home')}</span>
          </Link>
          <span>/</span>
          <span className="ys-breadcrumb-current">{t('header.nav_cases')}</span>
        </nav>

        <header className="ys-strategic-hero">
          <div className="ys-strategic-badge">
            <FileCode2 size={14} />
            <span>{t('cases_page.badge')}</span>
          </div>
          <h1 className="ys-strategic-title">
            {t('cases_page.title_1')}{' '}
            <span className="ys-accent-highlight">{t('cases_page.title_highlight')}</span>
          </h1>
          <p className="ys-strategic-subtitle">{t('cases_page.subtitle')}</p>

          <div className="ys-strategic-actions">
            <button
              type="button"
              className="ys-strategic-btn-primary"
              onClick={() => scrollToSection('contact')}
            >
              <span>{t('cases_page.cta_primary')}</span>
              <ArrowRight size={16} />
            </button>
            <Link to={getStrategicPath(lang, 'enterprise')} className="ys-strategic-btn-secondary">
              <span>{t('header.nav_enterprise')}</span>
              <ArrowRight size={15} />
            </Link>
            <Link to={getStrategicPath(lang, 'business')} className="ys-strategic-btn-secondary">
              <span>{t('header.nav_business')}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </header>

        <section className="ys-strategic-section" id="moven-case">
          <article className="ys-v2-moven">
            <MediaReveal views={movenViews} ariaLabel={t('visual_v2.moven.title')} />
            <div className="ys-v2-moven__copy">
              <div>
                <Badge variant="accent">{t('visual_v2.moven.badge')}</Badge>
              </div>
              <h2 className="ys-v2-moven__title">{t('visual_v2.moven.title')}</h2>
              <p className="ys-v2-moven__tagline">{t('visual_v2.moven.tagline')}</p>
              <dl className="ys-v2-moven__steps">
                {Array.isArray(movenSteps) &&
                  movenSteps.map((step) => (
                    <div key={step.label} className="ys-v2-moven__step">
                      <dt>{step.label}</dt>
                      <dd>{step.text}</dd>
                    </div>
                  ))}
              </dl>
              <div className="ys-v2-moven__stack">
                {Array.isArray(movenStack) &&
                  movenStack.map((tech) => (
                    <Badge key={tech} variant="neutral">
                      {tech}
                    </Badge>
                  ))}
              </div>
              <div className="ys-v2-moven__actions">
                <Button
                  href="https://somosmoven.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="primary"
                >
                  <span>{t('visual_v2.moven.cta_live')}</span>
                  <ExternalLink size={15} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </article>
        </section>

        <section className="ys-strategic-section">
          <div className="ys-strategic-section-head">
            <span className="ys-eyebrow">{t('cases_page.studies_eyebrow')}</span>
            <h2 className="ys-strategic-section-title">{t('cases_page.studies_title')}</h2>
            <p className="ys-strategic-section-desc">{t('cases_page.studies_desc')}</p>
          </div>

          {Array.isArray(studies) &&
            studies.map((cs) => (
              <article key={cs.id} id={cs.id} className="ys-case-study-block">
                <div className="ys-cs-header">
                  <div>
                    <div className="ys-cs-meta">
                      <span className="ys-cs-industry">{cs.industry}</span>
                      <span className="ys-cs-period">{cs.period}</span>
                    </div>
                    <h3 className="ys-cs-title">{cs.title}</h3>
                  </div>

                  <div className="ys-cs-kpi-pill">
                    <div className="ys-cs-kpi-val">{cs.kpiValue}</div>
                    <div className="ys-cs-kpi-lbl">{cs.kpiLabel}</div>
                  </div>
                </div>

                <div className="ys-cs-grid">
                  <div className="ys-cs-item">
                    <h4>{t('cases_page.labels.problem')}</h4>
                    <p>{cs.problem}</p>
                  </div>
                  <div className="ys-cs-item">
                    <h4>{t('cases_page.labels.baseline')}</h4>
                    <p>{cs.baseline}</p>
                  </div>
                  <div className="ys-cs-item">
                    <h4>{t('cases_page.labels.solution')}</h4>
                    <p>{cs.solution}</p>
                  </div>
                  <div className="ys-cs-item">
                    <h4>{t('cases_page.labels.measurement')}</h4>
                    <p>{cs.measurement}</p>
                  </div>
                </div>

                <div className="ys-cs-disclaimer">
                  <strong>
                    {lang === 'pt'
                      ? 'Escopo & Limitações do Cenário de Referência: '
                      : lang === 'es'
                      ? 'Alcance y Limitaciones del Escenario de Referencia: '
                      : 'Reference Scenario Scope & Limitations: '}
                  </strong>
                  {lang === 'pt'
                    ? 'Cenário arquitetural ilustrativo para fins de metodologia técnica. Métricas reais dependem de linha de base auditada antes do Discovery e condições específicas de tráfego e equipe.'
                    : lang === 'es'
                    ? 'Escenario arquitectónico ilustrativo con fines metodológicos. Los resultados reales dependen de una línea base auditada en el Discovery y de condiciones específicas de operación.'
                    : 'Illustrative architectural scenario for methodological reference. Actual production outcomes depend on an audited Discovery baseline and specific operational conditions.'}
                </div>

                <div className="ys-cs-stack-row">
                  <div className="ys-cs-stack-tags">
                    {Array.isArray(cs.stack) &&
                      cs.stack.map((tech, i) => <span key={i}>{tech}</span>)}
                  </div>
                </div>
              </article>
            ))}
        </section>

        <section className="ys-strategic-section" id="insights">
          <div className="ys-strategic-section-head">
            <span className="ys-eyebrow">{t('cases_page.insights_eyebrow')}</span>
            <h2 className="ys-strategic-section-title">{t('cases_page.insights_title')}</h2>
            <p className="ys-strategic-section-desc">{t('cases_page.insights_desc')}</p>
          </div>

          <div className="ys-insights-grid">
            {Array.isArray(insights) &&
              insights.map((item, idx) => (
                <article key={idx} id={`insight-${idx + 1}`} className="ys-insight-card">
                  <div className="ys-insight-meta">
                    <span>{item.category}</span>
                    <span>{item.readTime}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                  <div className="ys-insight-takeaway">
                    <strong>{t('cases_page.labels.takeaway')}</strong> {item.takeaway}
                  </div>
                  {ALL_INSIGHT_SLUGS[idx] && (
                    <div style={{ marginTop: '0.85rem' }}>
                      <Link
                        to={getInsightPath(lang, ALL_INSIGHT_SLUGS[idx])}
                        className="ys-strategic-btn-secondary"
                      >
                        <span>{t('insights_page.read_article')}</span>
                        <ArrowRight size={14} />
                      </Link>
                    </div>
                  )}
                </article>
              ))}
          </div>
        </section>
      </div>

      <LeadCaptureSection />
    </div>
  );
};
