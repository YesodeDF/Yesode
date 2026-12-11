import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  Code2,
  Cpu,
  GitBranch,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  getServicePath,
  normalizeLang,
  type ServiceSlug,
} from '@yesode/shared/i18n/routes';
import { Container, EditorialHeading, Reveal, Section } from '@/design-system';
import './ValuePillars.css';

interface BentoSpec {
  index: number;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  slug: ServiceSlug;
  layout: 'hero' | 'accent' | 'third' | 'wide';
  surface?: 'contrast';
  tone?: 'soft-amber';
}

const BENTO_ITEMS: BentoSpec[] = [
  { index: 0, icon: Search, slug: 'architecture', layout: 'hero', surface: 'contrast' },
  { index: 1, icon: Sparkles, slug: 'automation', layout: 'accent', tone: 'soft-amber' },
  { index: 2, icon: Code2, slug: 'custom_software', layout: 'third' },
  { index: 3, icon: Cpu, slug: 'integration', layout: 'third' },
  { index: 4, icon: ShieldCheck, slug: 'devops', layout: 'third' },
  { index: 5, icon: GitBranch, slug: 'modernization', layout: 'wide' },
];

const CapabilitySvg: React.FC<{ slug: ServiceSlug }> = ({ slug }) => {
  switch (slug) {
    case 'architecture':
      return (
        <svg className="ys-v2-bento-card__diagram" viewBox="0 0 320 76" aria-hidden="true">
          <rect x="8" y="18" width="76" height="40" rx="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <rect x="122" y="10" width="76" height="56" rx="10" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.75" />
          <rect x="236" y="18" width="76" height="40" rx="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <line x1="84" y1="38" x2="122" y2="38" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
          <line x1="198" y1="38" x2="236" y2="38" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
          <circle cx="160" cy="38" r="7" fill="currentColor" />
        </svg>
      );
    case 'automation':
      return (
        <svg className="ys-v2-bento-card__diagram" viewBox="0 0 260 76" aria-hidden="true">
          <circle cx="34" cy="38" r="14" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M 48 38 L 98 38" stroke="currentColor" strokeWidth="1.5" />
          <polygon points="130,12 162,38 130,64 98,38" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" />
          <path d="M 162 38 L 212 38" stroke="currentColor" strokeWidth="1.5" />
          <rect x="212" y="24" width="36" height="28" rx="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'modernization':
      return (
        <svg className="ys-v2-bento-card__diagram" viewBox="0 0 320 76" aria-hidden="true">
          <rect x="10" y="18" width="84" height="40" rx="8" fill="none" stroke="currentColor" strokeOpacity="0.5" strokeDasharray="4 4" strokeWidth="1.5" />
          <path d="M 94 38 C 138 38 138 18 182 18" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <path d="M 94 38 C 138 38 138 58 182 58" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <rect x="182" y="6" width="124" height="24" rx="6" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" />
          <rect x="182" y="46" width="124" height="24" rx="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    default:
      return (
        <svg className="ys-v2-bento-card__diagram" viewBox="0 0 220 60" aria-hidden="true">
          <line x1="12" y1="30" x2="208" y2="30" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.25" />
          <circle cx="42" cy="30" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="110" cy="30" r="9" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="178" cy="30" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
  }
};

export const ValuePillars: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);

  return (
    <Section surface="default" id="pillars">
      <Container>
        <EditorialHeading
          index="02"
          eyebrow={t('pillars.eyebrow')}
          title={
            <>
              {t('pillars.title')}
              <span className="ys-accent-highlight">{t('pillars.title_highlight')}</span>
              {t('pillars.title_suffix')}
            </>
          }
          subtitle={t('pillars.subtitle')}
        />

        <div className="ys-v2-bento">
          {BENTO_ITEMS.map((item) => {
            const Icon = item.icon;
            const target = getServicePath(lang, item.slug);
            const isWide = item.layout === 'wide';

            return (
              <Reveal
                key={item.slug}
                delayMs={item.index * 45}
                className={`ys-v2-bento__cell ys-v2-bento__cell--${item.layout}`}
              >
                <Link
                  to={target}
                  data-surface={item.surface}
                  className={[
                    'ys-v2-bento-card',
                    item.tone === 'soft-amber' ? 'ys-v2-bento-card--soft-amber' : '',
                    isWide ? 'ys-v2-bento-card--wide' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <div>
                    <div className="ys-v2-bento-card__head">
                      <span className="ys-v2-bento-card__icon" aria-hidden="true">
                        <Icon size={20} strokeWidth={2} />
                      </span>
                      <span className="ys-v2-bento-card__tag">
                        {t(`pillars.items.${item.index}.tag`)}
                      </span>
                    </div>

                    <h3 className="ys-v2-bento-card__title">
                      {t(`pillars.items.${item.index}.title`)}
                    </h3>
                    <div className="ys-v2-bento-card__semantic">
                      {t(`pillars.items.${item.index}.semantic`)}
                    </div>
                    <p className="ys-v2-bento-card__desc">
                      {t(`pillars.items.${item.index}.desc`)}
                    </p>
                  </div>

                  <div>
                    <CapabilitySvg slug={item.slug} />
                    <span className="ys-v2-bento-card__foot">
                      <span>{t(`service_pages.${item.slug}.breadcrumb`)}</span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
};
