import React from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ExternalLink, Layers, TrendingDown, Zap } from 'lucide-react';
import { getStrategicPath, normalizeLang } from '@yesode/shared/i18n/routes';
import {
  Badge,
  Button,
  Container,
  EditorialHeading,
  MediaReveal,
  Reveal,
  Section,
  type MediaView,
} from '@/design-system';
import './Cases.css';

const REFERENCE_SCENARIOS = [
  { kpi: 'DORA', icon: TrendingDown, anchor: 'fintech-latam' },
  { kpi: 'SLOs', icon: Zap, anchor: 'healthtech-br' },
  { kpi: 'Outbox', icon: Layers, anchor: 'retail-omnichannel' },
];

export const Cases: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const casesPath = getStrategicPath(lang, 'cases');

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
      alt: 'MOVEN — Prancha completa de identidade visual e produto digital',
      width: 1024,
      height: 1536,
      scrollable: true,
    },
  ];

  return (
    <Section surface="elevated" id="cases" ariaLabel={t('cases.aria_label')}>
      <Container>
        <EditorialHeading
          index="03"
          eyebrow={t('cases.eyebrow')}
          title={
            <>
              {t('cases.title')}
              <span className="ys-accent-highlight">{t('cases.title_highlight')}</span>
            </>
          }
          subtitle={t('cases.subtitle')}
        />

        {/* Real Production Project — MOVEN */}
        <Reveal>
          <article id="moven-case" className="ys-v2-moven">
            <MediaReveal views={movenViews} ariaLabel={t('visual_v2.moven.title')} />

            <div className="ys-v2-moven__copy">
              <div>
                <Badge variant="accent">{t('visual_v2.moven.badge')}</Badge>
              </div>
              <h3 className="ys-v2-moven__title">{t('visual_v2.moven.title')}</h3>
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
                <Button to={casesPath} variant="secondary">
                  <span>{t('visual_v2.moven.cta_cases')}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Button>
              </div>
            </div>
          </article>
        </Reveal>

        {/* Reference Architectural Blueprints */}
        <div className="ys-v2-ref-cases">
          <div className="ys-v2-ref-cases__head">
            <span className="ys-v2-ref-cases__eyebrow">{t('visual_v2.cases_ref.eyebrow')}</span>
            <p className="ys-v2-ref-cases__subtitle">{t('visual_v2.cases_ref.subtitle')}</p>
          </div>

          <div className="ys-v2-ref-cases__grid">
            {REFERENCE_SCENARIOS.map((item, index) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.anchor} delayMs={index * 60}>
                  <article className="ys-v2-ref-card">
                    <div className="ys-v2-ref-card__top">
                      <Badge variant="neutral">{t(`cases.items.${index}.industry`)}</Badge>
                      <Badge variant="accent">{t(`cases.items.${index}.badge`)}</Badge>
                    </div>

                    <h3 className="ys-v2-ref-card__title">{t(`cases.items.${index}.title`)}</h3>

                    <div className="ys-v2-ref-card__kpi">
                      <Icon size={18} className="ys-v2-ref-card__kpi-icon" aria-hidden="true" />
                      <div>
                        <span className="ys-v2-ref-card__kpi-val">{item.kpi}</span>
                        <span className="ys-v2-ref-card__kpi-lbl">
                          {t(`cases.items.${index}.kpiLabel`)}
                        </span>
                      </div>
                    </div>

                    <dl className="ys-v2-ref-card__delta">
                      <div>
                        <dt>{t('cases.before')}</dt>
                        <dd>{t(`cases.items.${index}.before`)}</dd>
                      </div>
                      <div>
                        <dt>{t('cases.after')}</dt>
                        <dd>{t(`cases.items.${index}.after`)}</dd>
                      </div>
                    </dl>

                    <div className="ys-v2-ref-card__foot">
                      <span className="ys-v2-ref-card__method">
                        {t(`cases.items.${index}.methodology`)}
                      </span>
                      <Button to={`${casesPath}#${item.anchor}`} variant="link">
                        <span>{t('cases.read_full_case')}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Button>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </div>
      </Container>
    </Section>
  );
};
