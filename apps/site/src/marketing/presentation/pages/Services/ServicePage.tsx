import React from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, CheckCircle2, Layers, ShieldAlert } from 'lucide-react';
import { SeoHead } from '@yesode/shared/ui';
import { AuroraBackground, BlurText, ShinyText } from '@yesode/shared/reactbits';
import { LeadCaptureSection } from '@/leads/presentation/LeadCaptureSection.tsx';
import { scrollToSection } from '@yesode/shared/telemetry';
import { trackEvent } from '@yesode/shared/telemetry';
import {
  BASE_URL,
  getInsightPath,
  getLocaleCode,
  getServiceAlternates,
  getServiceFromPathname,
  getServicePath,
  getStrategicPath,
  normalizeLang,
  type InsightSlug,
  type ServiceSlug,
} from '@yesode/shared/i18n/routes';
import '../StrategicPages.scss';

interface FaqItem {
  q: string;
  a: string;
}

const RELATED_SERVICES: Record<ServiceSlug, ServiceSlug[]> = {
  modernization: ['architecture', 'integration', 'devops'],
  integration: ['custom_software', 'automation', 'modernization'],
  automation: ['integration', 'custom_software', 'architecture'],
  architecture: ['modernization', 'devops', 'custom_software'],
  custom_software: ['architecture', 'integration', 'automation'],
  devops: ['architecture', 'modernization', 'integration'],
};

const SERVICE_CROSS_LINKS: Record<ServiceSlug, { insight: InsightSlug; labPath: string; labLabel: string }> = {
  modernization: { insight: 'legacy-modernization', labPath: 'outbox', labLabel: 'Labs: Unit of Work & Outbox' },
  integration: { insight: 'erp-crm-integration', labPath: 'idempotency', labLabel: 'Labs: Idempotency & Webhooks' },
  automation: { insight: 'applied-ai-roi', labPath: 'outbox', labLabel: 'Labs: Event Outbox Sandbox' },
  architecture: { insight: 'engineering-vs-software-house', labPath: 'outbox', labLabel: 'Labs: Architecture Sandboxes' },
  custom_software: { insight: 'custom-architecture', labPath: 'idempotency', labLabel: 'Labs: Idempotency Lab' },
  devops: { insight: 'dora-observability-practice', labPath: 'observatory', labLabel: 'Labs: Observatory Telemetry' },
};

export const ServicePage: React.FC<{ serviceSlug?: ServiceSlug }> = ({ serviceSlug }) => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const location = useLocation();
  const lang = normalizeLang(rawLang);

  const resolvedSlug: ServiceSlug =
    serviceSlug || getServiceFromPathname(location.pathname) || 'modernization';
  const keyPrefix = `service_pages.${resolvedSlug}`;
  const canonical = `${BASE_URL}${getServicePath(lang, resolvedSlug)}`;

  const signals = t(`${keyPrefix}.signals`, { returnObjects: true }) as string[];
  const fitFor = t(`${keyPrefix}.fit_for`, { returnObjects: true }) as string[];
  const notFitFor = t(`${keyPrefix}.not_fit_for`, { returnObjects: true }) as string[];
  const steps = t(`${keyPrefix}.steps`, { returnObjects: true }) as Array<{
    title: string;
    desc: string;
  }>;
  const deliverables = t(`${keyPrefix}.deliverables`, { returnObjects: true }) as string[];
  const tradeoffs = t(`${keyPrefix}.tradeoffs`, { returnObjects: true }) as string[];
  const faqs = t(`${keyPrefix}.faqs`, { returnObjects: true }) as FaqItem[];
  const keywords = t(`${keyPrefix}.keywords`, { returnObjects: true }) as string[];

  const jsonLd: Record<string, any>[] = [
    {
      '@type': 'Service',
      '@id': `${canonical}#service`,
      name: t(`${keyPrefix}.h1`),
      serviceType: t(`${keyPrefix}.service_type`),
      description: t(`${keyPrefix}.seo_desc`),
      url: canonical,
      provider: {
        '@id': `${BASE_URL}/#organization`,
      },
      areaServed:
        lang === 'pt'
          ? [{ '@type': 'Country', name: 'Brazil' }]
          : [
              { '@type': 'Country', name: 'Brazil' },
              { '@type': 'Place', name: 'Global' },
            ],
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
          name: t(`${keyPrefix}.breadcrumb`),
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
        alternates={getServiceAlternates(resolvedSlug)}
        jsonLd={jsonLd}
      />

      <div className="container">
        <nav className="ys-strategic-breadcrumb" aria-label="Breadcrumb">
          <Link to={`/${lang}`}>
            <ArrowLeft size={14} />
            <span>{t('tools.seo.breadcrumb_home')}</span>
          </Link>
          <span>/</span>
          <span className="ys-breadcrumb-current">{t(`${keyPrefix}.breadcrumb`)}</span>
        </nav>

        <AuroraBackground>
        <header className="ys-strategic-hero">
          <div className="ys-strategic-badge">
            <Layers size={14} />
            <ShinyText>{t(`${keyPrefix}.badge`)}</ShinyText>
          </div>
          <h1 className="ys-strategic-title"><BlurText text={t(`${keyPrefix}.h1`)} /></h1>
          <p className="ys-strategic-subtitle">{t(`${keyPrefix}.subtitle`)}</p>

          <div className="ys-strategic-actions">
            <button
              type="button"
              className="ys-strategic-btn-primary"
              onClick={() => {
                trackEvent('lead_cta_click', {
                  page_path: location.pathname,
                  cta_name: `service_${resolvedSlug}_primary`,
                  segment: resolvedSlug,
                  language: lang,
                });
                scrollToSection('contact');
              }}
            >
              <span>{t(`${keyPrefix}.cta_primary`)}</span>
              <ArrowRight size={16} />
            </button>
            <Link to={getStrategicPath(lang, 'cases')} className="ys-strategic-btn-secondary">
              <span>{t('enterprise_page.cta_secondary')}</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </header>
        </AuroraBackground>

        <section className="ys-strategic-section">
          <div className="ys-strategic-section-head">
            <span className="ys-eyebrow">{t('service_pages.common.signals_eyebrow')}</span>
            <h2 className="ys-strategic-section-title">{t(`${keyPrefix}.signals_title`)}</h2>
          </div>
          <div className="ys-services-grid">
            <article className="ys-service-card">
              <h3 className="ys-service-title">{t('service_pages.common.when_needed')}</h3>
              <ul className="ys-service-deliverables">
                {Array.isArray(signals) && signals.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>
            <article className="ys-service-card">
              <h3 className="ys-service-title">{t('service_pages.common.fit_title')}</h3>
              <ul className="ys-service-deliverables">
                {Array.isArray(fitFor) && fitFor.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>
            <article className="ys-service-card">
              <h3 className="ys-service-title">{t('service_pages.common.not_fit_title')}</h3>
              <ul className="ys-service-deliverables">
                {Array.isArray(notFitFor) && notFitFor.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>
          </div>
        </section>

        <section className="ys-strategic-section">
          <div className="ys-strategic-section-head">
            <span className="ys-eyebrow">{t('service_pages.common.approach_eyebrow')}</span>
            <h2 className="ys-strategic-section-title">{t(`${keyPrefix}.approach_title`)}</h2>
          </div>
          <div className="ys-services-grid">
            {Array.isArray(steps) &&
              steps.map((step, idx) => (
                <article key={idx} className="ys-service-card">
                  <span className="ys-service-tag">{`0${idx + 1}`}</span>
                  <h3 className="ys-service-title">{step.title}</h3>
                  <p className="ys-service-desc">{step.desc}</p>
                </article>
              ))}
          </div>
        </section>

        <section className="ys-strategic-section">
          <div className="ys-services-grid">
            <article className="ys-service-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <CheckCircle2 size={18} />
                <h2 className="ys-service-title" style={{ margin: 0 }}>
                  {t('service_pages.common.deliverables_title')}
                </h2>
              </div>
              <ul className="ys-service-deliverables">
                {Array.isArray(deliverables) &&
                  deliverables.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>

            <article className="ys-service-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <ShieldAlert size={18} />
                <h2 className="ys-service-title" style={{ margin: 0 }}>
                  {t('service_pages.common.tradeoffs_title')}
                </h2>
              </div>
              <ul className="ys-service-deliverables">
                {Array.isArray(tradeoffs) &&
                  tradeoffs.map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </article>
          </div>
        </section>

        {Array.isArray(faqs) && faqs.length > 0 && (
          <section className="ys-strategic-section">
            <div className="ys-strategic-section-head">
              <h2 className="ys-strategic-section-title">{t('service_pages.common.faq_title')}</h2>
            </div>
            <div className="ys-services-grid">
              {faqs.map((faq, idx) => (
                <article key={idx} className="ys-service-card">
                  <h3 className="ys-service-title">{faq.q}</h3>
                  <p className="ys-service-desc">{faq.a}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="ys-strategic-section">
          <div className="ys-strategic-section-head">
            <h2 className="ys-strategic-section-title">{t('service_pages.common.related_title')}</h2>
          </div>
          <div className="ys-strategic-actions">
            {RELATED_SERVICES[resolvedSlug].map((rel) => (
              <Link key={rel} to={getServicePath(lang, rel)} className="ys-strategic-btn-secondary">
                <span>{t(`service_pages.${rel}.breadcrumb`)}</span>
                <ArrowRight size={15} />
              </Link>
            ))}
            <Link
              to={getInsightPath(lang, SERVICE_CROSS_LINKS[resolvedSlug].insight)}
              className="ys-strategic-btn-secondary"
            >
              <span>{t(`insights_page.articles.${SERVICE_CROSS_LINKS[resolvedSlug].insight}.category`)}</span>
              <ArrowRight size={15} />
            </Link>
            <a
              href={`https://labs.yesode.com/${lang}/${SERVICE_CROSS_LINKS[resolvedSlug].labPath}`}
              target="_blank"
              rel="noreferrer"
              className="ys-strategic-btn-secondary"
            >
              <span>{SERVICE_CROSS_LINKS[resolvedSlug].labLabel}</span>
              <ArrowRight size={15} />
            </a>
          </div>
        </section>
      </div>

      <LeadCaptureSection />
    </div>
  );
};
