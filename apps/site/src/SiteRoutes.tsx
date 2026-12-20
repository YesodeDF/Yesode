import React from 'react';
import { Routes, Route, Navigate, useLocation, useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SiteHeader } from '@/marketing/presentation/components/Layout/SiteHeader';
import { SiteFooter } from '@/marketing/presentation/components/Layout/SiteFooter';
import { Hero } from '@/marketing/presentation/components/Hero/Hero';
import { TrustedBySection } from '@/client-showcase';
import { CommercialJourneys } from '@/marketing/presentation/components/CommercialJourneys/CommercialJourneys';
import { ProductsShowcase } from '@/marketing/presentation/components/ProductsShowcase/ProductsShowcase';
import { ValuePillars } from '@/marketing/presentation/components/ValuePillars/ValuePillars';
import { Cases } from '@/marketing/presentation/components/Cases/Cases';
import { EngineeringApproach } from '@/marketing/presentation/components/EngineeringApproach/EngineeringApproach';
import { Process } from '@/marketing/presentation/components/Process/Process';
import { ProofOfEngineering } from '@/marketing/presentation/components/ProofOfEngineering/ProofOfEngineering';
import { FAQ } from '@/marketing/presentation/components/FAQ/FAQ';
import { LeadCaptureSection } from '@/leads/presentation/LeadCaptureSection';
import { PrivacyPolicy } from '@/marketing/presentation/pages/Legal/PrivacyPolicy';
import { TermsOfUse } from '@/marketing/presentation/pages/Legal/TermsOfUse';
import { EnterprisePage } from '@/marketing/presentation/pages/Enterprise/EnterprisePage';
import { BusinessPage } from '@/marketing/presentation/pages/Business/BusinessPage';
import { CasesPage } from '@/marketing/presentation/pages/Cases/CasesPage';
import { AboutPage } from '@/marketing/presentation/pages/About/AboutPage';
import { ServicePage } from '@/marketing/presentation/pages/Services/ServicePage';
import { InsightsPage } from '@/marketing/presentation/pages/Insights/InsightsPage';
import { NotFoundPage } from '@/marketing/presentation/pages/NotFound/NotFoundPage';
import { GelaiProposalPage } from '@/proposals/gelai/GelaiProposalPage';
import { SeoHead } from '@yesode/shared/seo-head';
import {
  BASE_URL,
  getHomeAlternates,
  getLocaleCode,
  normalizeLang,
} from '@yesode/shared/i18n/routes';
import './site.css';

const LABS_BASE_URL = (import.meta.env.VITE_LABS_URL || 'https://labs.yesode.com').trim();

const SiteHomePage: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const canonical = `${BASE_URL}/${lang}`;

  const pillarItems = t('pillars.items', { returnObjects: true }) as Array<{
    title: string;
    semantic?: string;
    desc: string;
  }>;
  const seoKeywords = t('seo.keywords', { returnObjects: true }) as string[];

  const jsonLd: Record<string, unknown>[] = [
    {
      '@type': 'ProfessionalService',
      '@id': `${canonical}#professional-service`,
      name: 'Yesode',
      url: canonical,
      image: `${BASE_URL}/og-cover.png`,
      description: t('seo.description'),
      provider: {
        '@id': `${BASE_URL}/#organization`,
      },
      areaServed: ['BR', 'US', 'EU', 'LATAM'],
      knowsLanguage: ['pt-BR', 'en', 'es'],
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: t('pillars.eyebrow'),
        itemListElement: Array.isArray(pillarItems)
          ? pillarItems.map((item) => ({
              '@type': 'Offer',
              itemOffered: {
                '@type': 'Service',
                name: item.semantic ? `${item.title} — ${item.semantic}` : item.title,
                description: item.desc,
              },
            }))
          : [],
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: t('tools.seo.breadcrumb_home'),
          item: canonical,
        },
      ],
    },
  ];

  return (
    <>
      <SeoHead
        title={t('seo.title')}
        description={t('seo.description')}
        canonicalUrl={canonical}
        keywords={Array.isArray(seoKeywords) ? seoKeywords : []}
        locale={getLocaleCode(lang)}
        lang={lang}
        alternates={getHomeAlternates()}
        jsonLd={jsonLd}
      />
      <Hero />
      <TrustedBySection />
      <CommercialJourneys />
      <ValuePillars />
      <Cases />
      <ProofOfEngineering />
      <EngineeringApproach />
      <Process />
      <ProductsShowcase labsBaseUrl={LABS_BASE_URL} />
      <FAQ />
      <LeadCaptureSection />
    </>
  );
};

const detectLanguage = (): string => {
  const saved = localStorage.getItem('i18nextLng');
  if (saved && ['en', 'pt', 'es'].includes(saved)) {
    return saved;
  }
  const browserLang = navigator.language.split('-')[0];
  if (['en', 'pt', 'es'].includes(browserLang)) {
    return browserLang;
  }
  return 'pt';
};

const SiteLanguageLayout: React.FC = () => {
  const { lang } = useParams<{ lang: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { i18n } = useTranslation();

  React.useEffect(() => {
    if (!lang || !['en', 'pt', 'es'].includes(lang)) {
      const detected = detectLanguage();
      const cleanPath = location.pathname;
      navigate(`/${detected}${cleanPath}${location.search}${location.hash}`, { replace: true });
    } else {
      if (i18n.language !== lang) {
        i18n.changeLanguage(lang);
      }
      localStorage.setItem('i18nextLng', lang);
    }
  }, [lang, i18n, location.pathname, location.search, location.hash, navigate]);

  if (!lang || !['en', 'pt', 'es'].includes(lang)) {
    return null;
  }

  return (
    <>
      <SiteHeader labsBaseUrl={LABS_BASE_URL} />
      <main id="main">
        <Routes>
          <Route path="/" element={<SiteHomePage />} />

          {/* Strategic Commercial Journeys & Case Studies */}
          <Route path="/enterprise" element={<EnterprisePage />} />
          <Route path="/business" element={<BusinessPage />} />
          <Route path="/cases" element={<CasesPage />} />
          <Route path="/case-studies" element={<CasesPage />} />
          <Route path="/casos-de-estudio" element={<CasesPage />} />
          <Route path="/sobre" element={<AboutPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/nosotros" element={<AboutPage />} />

          {/* Dedicated B2B Service Pages */}
          <Route path="/servicos/modernizacao-de-sistemas" element={<ServicePage serviceSlug="modernization" />} />
          <Route path="/servicos/integracao-erp-crm" element={<ServicePage serviceSlug="integration" />} />
          <Route path="/servicos/automacao-processos-ia" element={<ServicePage serviceSlug="automation" />} />
          <Route path="/servicos/arquitetura-de-software" element={<ServicePage serviceSlug="architecture" />} />
          <Route path="/servicos/software-sob-medida" element={<ServicePage serviceSlug="custom_software" />} />
          <Route path="/servicos/devops-observabilidade" element={<ServicePage serviceSlug="devops" />} />
          <Route path="/services/legacy-modernization" element={<ServicePage serviceSlug="modernization" />} />
          <Route path="/services/erp-crm-integration" element={<ServicePage serviceSlug="integration" />} />
          <Route path="/services/ai-process-automation" element={<ServicePage serviceSlug="automation" />} />
          <Route path="/services/software-architecture" element={<ServicePage serviceSlug="architecture" />} />
          <Route path="/services/custom-software" element={<ServicePage serviceSlug="custom_software" />} />
          <Route path="/services/devops-observability" element={<ServicePage serviceSlug="devops" />} />
          <Route path="/servicios/modernizacion-de-sistemas" element={<ServicePage serviceSlug="modernization" />} />
          <Route path="/servicios/integracion-erp-crm" element={<ServicePage serviceSlug="integration" />} />
          <Route path="/servicios/automatizacion-procesos-ia" element={<ServicePage serviceSlug="automation" />} />
          <Route path="/servicios/arquitectura-de-software" element={<ServicePage serviceSlug="architecture" />} />
          <Route path="/servicios/software-a-medida" element={<ServicePage serviceSlug="custom_software" />} />
          <Route path="/servicios/devops-observabilidad" element={<ServicePage serviceSlug="devops" />} />

          {/* Technical Insights Hub & Articles */}
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/insights/arquitetura-propria-vs-saas" element={<InsightsPage insightSlug="custom-architecture" />} />
          <Route path="/insights/when-to-build-custom-architecture" element={<InsightsPage insightSlug="custom-architecture" />} />
          <Route path="/insights/arquitectura-propia-vs-saas" element={<InsightsPage insightSlug="custom-architecture" />} />
          <Route path="/insights/modernizacao-legado-strangler-fig" element={<InsightsPage insightSlug="legacy-modernization" />} />
          <Route path="/insights/legacy-modernization-strangler-fig" element={<InsightsPage insightSlug="legacy-modernization" />} />
          <Route path="/insights/modernizacion-legado-strangler-fig" element={<InsightsPage insightSlug="legacy-modernization" />} />
          <Route path="/insights/roi-automacao-processos-empresariais" element={<InsightsPage insightSlug="automation-roi" />} />
          <Route path="/insights/business-process-automation-roi" element={<InsightsPage insightSlug="automation-roi" />} />
          <Route path="/insights/roi-automatizacion-procesos" element={<InsightsPage insightSlug="automation-roi" />} />
          <Route path="/insights/integracao-erp-crm-idempotencia" element={<InsightsPage insightSlug="erp-crm-integration" />} />
          <Route path="/insights/resilient-erp-crm-integration" element={<InsightsPage insightSlug="erp-crm-integration" />} />
          <Route path="/insights/integracion-erp-crm-idempotencia" element={<InsightsPage insightSlug="erp-crm-integration" />} />
          <Route path="/insights/ia-aplicada-empresas-roi-real" element={<InsightsPage insightSlug="applied-ai-roi" />} />
          <Route path="/insights/applied-ai-enterprise-roi" element={<InsightsPage insightSlug="applied-ai-roi" />} />
          <Route path="/insights/ia-aplicada-empresas-roi" element={<InsightsPage insightSlug="applied-ai-roi" />} />
          <Route path="/insights/consultoria-engenharia-vs-software-house" element={<InsightsPage insightSlug="engineering-vs-software-house" />} />
          <Route path="/insights/engineering-consultancy-vs-software-house" element={<InsightsPage insightSlug="engineering-vs-software-house" />} />
          <Route path="/insights/consultoria-ingenieria-vs-software-house" element={<InsightsPage insightSlug="engineering-vs-software-house" />} />
          <Route path="/insights/metricas-dora-observabilidade-pratica" element={<InsightsPage insightSlug="dora-observability-practice" />} />
          <Route path="/insights/dora-metrics-observability-practice" element={<InsightsPage insightSlug="dora-observability-practice" />} />
          <Route path="/insights/metricas-dora-observabilidad-practica" element={<InsightsPage insightSlug="dora-observability-practice" />} />

          {/* Legal routes across languages */}
          <Route path="/politica-de-privacidade" element={<PrivacyPolicy />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/politica-de-privacidad" element={<PrivacyPolicy />} />
          <Route path="/termos-de-uso" element={<TermsOfUse />} />
          <Route path="/terms-of-use" element={<TermsOfUse />} />
          <Route path="/terminos-de-uso" element={<TermsOfUse />} />
          <Route path="/proposta/gelai" element={<GelaiProposalPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <SiteFooter labsBaseUrl={LABS_BASE_URL} />
    </>
  );
};

export const SiteRoutes: React.FC = () => {
  return (
    <Routes>
      <Route path="/home" element={<Navigate to="/pt" replace />} />
      <Route path="/home/*" element={<Navigate to="/pt" replace />} />
      <Route path="/proposta/gelai" element={<Navigate to="/pt/proposta/gelai" replace />} />
      <Route path="/:lang/*" element={<SiteLanguageLayout />} />
      <Route path="*" element={<SiteLanguageLayout />} />
    </Routes>
  );
};
