import React from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Building2, CheckCircle2, Cpu, FileCode2 } from 'lucide-react';
import { getStrategicPath, normalizeLang } from '@yesode/shared/i18n/routes';
import {
  Badge,
  Button,
  Container,
  EditorialHeading,
  Reveal,
  Section,
  SpotlightCard,
} from '@/design-system';
import './CommercialJourneys.css';

export const CommercialJourneys: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);

  const enterpriseBullets = t('journeys.enterprise.bullets', { returnObjects: true }) as string[];
  const businessBullets = t('journeys.business.bullets', { returnObjects: true }) as string[];

  return (
    <Section surface="contrast" id="solutions" ariaLabel={t('journeys.aria_label')}>
      <Container>
        <EditorialHeading
          index="01"
          eyebrow={t('journeys.eyebrow')}
          title={
            <>
              {t('journeys.title')}
              <span className="ys-accent-highlight">{t('journeys.title_highlight')}</span>
              {t('journeys.title_suffix')}
            </>
          }
          subtitle={t('journeys.subtitle')}
        />

        <div className="ys-v2-solutions__grid">
          <Reveal>
            <SpotlightCard>
              <article className="ys-v2-solution-card">
                <div className="ys-v2-solution-card__top">
                  <Badge variant="accent">
                    <Building2 size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('journeys.enterprise.badge')}</span>
                  </Badge>
                  <span className="ys-v2-solution-card__audience">
                    {t('journeys.enterprise.audience')}
                  </span>
                </div>

                <h3 className="ys-v2-solution-card__title">{t('journeys.enterprise.title')}</h3>
                <p className="ys-v2-solution-card__semantic">{t('journeys.enterprise.semantic')}</p>
                <p className="ys-v2-solution-card__desc">{t('journeys.enterprise.desc')}</p>

                <ul className="ys-v2-solution-card__list">
                  {Array.isArray(enterpriseBullets) &&
                    enterpriseBullets.map((item, i) => (
                      <li key={i}>
                        <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                </ul>

                <div className="ys-v2-solution-card__footer">
                  <Button
                    to={getStrategicPath(lang, 'enterprise')}
                    variant="primary"
                    fullWidth
                  >
                    <span>{t('journeys.enterprise.cta').replace(/\s*→\s*$/, '')}</span>
                    <ArrowRight size={16} strokeWidth={2.3} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            </SpotlightCard>
          </Reveal>

          <Reveal delayMs={80}>
            <SpotlightCard>
              <article className="ys-v2-solution-card">
                <div className="ys-v2-solution-card__top">
                  <Badge variant="neutral">
                    <Cpu size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('journeys.business.badge')}</span>
                  </Badge>
                  <span className="ys-v2-solution-card__audience">
                    {t('journeys.business.audience')}
                  </span>
                </div>

                <h3 className="ys-v2-solution-card__title">{t('journeys.business.title')}</h3>
                <p className="ys-v2-solution-card__semantic">{t('journeys.business.semantic')}</p>
                <p className="ys-v2-solution-card__desc">{t('journeys.business.desc')}</p>

                <ul className="ys-v2-solution-card__list">
                  {Array.isArray(businessBullets) &&
                    businessBullets.map((item, i) => (
                      <li key={i}>
                        <CheckCircle2 size={16} strokeWidth={2.2} aria-hidden="true" />
                        <span>{item}</span>
                      </li>
                    ))}
                </ul>

                <div className="ys-v2-solution-card__footer">
                  <Button
                    to={getStrategicPath(lang, 'business')}
                    variant="secondary"
                    fullWidth
                  >
                    <span>{t('journeys.business.cta').replace(/\s*→\s*$/, '')}</span>
                    <ArrowRight size={16} strokeWidth={2.3} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            </SpotlightCard>
          </Reveal>
        </div>

        <Reveal delayMs={120}>
          <div className="ys-v2-evidence-bar">
            <div className="ys-v2-evidence-bar__info">
              <FileCode2 size={20} className="ys-v2-evidence-bar__icon" aria-hidden="true" />
              <div>
                <strong className="ys-v2-evidence-bar__title">{t('journeys.cases_bar.title')}</strong>
                <span className="ys-v2-evidence-bar__desc">{t('journeys.cases_bar.desc')}</span>
              </div>
            </div>
            <Button to={getStrategicPath(lang, 'cases')} variant="link">
              <span>{t('journeys.cases_bar.cta')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </Reveal>
      </Container>
    </Section>
  );
};
