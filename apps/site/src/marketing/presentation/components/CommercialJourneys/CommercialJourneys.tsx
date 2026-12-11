import React from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { getStrategicPath, normalizeLang } from '@yesode/shared/i18n/routes';
import { Button, Container, EditorialHeading, Reveal, Section } from '@/design-system';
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

        <div className="ys-v2-solutions__split">
          <Reveal className="ys-v2-solution-col">
            <article className="ys-v2-solution-col" style={{ padding: 0, border: 0 }}>
              <div className="ys-v2-solution-col__meta">
                <span className="ys-v2-solution-col__num">01 / ENTERPRISE</span>
                <span className="ys-v2-solution-col__audience">
                  {t('journeys.enterprise.audience')}
                </span>
              </div>

              <h3 className="ys-v2-solution-col__title">{t('journeys.enterprise.title')}</h3>
              <p className="ys-v2-solution-col__semantic">{t('journeys.enterprise.semantic')}</p>
              <p className="ys-v2-solution-col__desc">{t('journeys.enterprise.desc')}</p>

              <ul className="ys-v2-solution-col__list">
                {Array.isArray(enterpriseBullets) &&
                  enterpriseBullets.map((item, i) => <li key={i}>{item}</li>)}
              </ul>

              <div className="ys-v2-solution-col__footer">
                <Button to={getStrategicPath(lang, 'enterprise')} variant="primary">
                  <span>{t('journeys.enterprise.cta').replace(/\s*→\s*$/, '')}</span>
                  <ArrowUpRight size={16} strokeWidth={2.2} aria-hidden="true" />
                </Button>
              </div>
            </article>
          </Reveal>

          <Reveal delayMs={70} className="ys-v2-solution-col">
            <article className="ys-v2-solution-col" style={{ padding: 0, border: 0 }}>
              <div className="ys-v2-solution-col__meta">
                <span className="ys-v2-solution-col__num">02 / BUSINESS</span>
                <span className="ys-v2-solution-col__audience">
                  {t('journeys.business.audience')}
                </span>
              </div>

              <h3 className="ys-v2-solution-col__title">{t('journeys.business.title')}</h3>
              <p className="ys-v2-solution-col__semantic">{t('journeys.business.semantic')}</p>
              <p className="ys-v2-solution-col__desc">{t('journeys.business.desc')}</p>

              <ul className="ys-v2-solution-col__list">
                {Array.isArray(businessBullets) &&
                  businessBullets.map((item, i) => <li key={i}>{item}</li>)}
              </ul>

              <div className="ys-v2-solution-col__footer">
                <Button to={getStrategicPath(lang, 'business')} variant="secondary">
                  <span>{t('journeys.business.cta').replace(/\s*→\s*$/, '')}</span>
                  <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />
                </Button>
              </div>
            </article>
          </Reveal>
        </div>

        <Reveal delayMs={100}>
          <div className="ys-v2-evidence-bar">
            <div className="ys-v2-evidence-bar__info">
              <strong className="ys-v2-evidence-bar__title">{t('journeys.cases_bar.title')}</strong>
              <span className="ys-v2-evidence-bar__desc">{t('journeys.cases_bar.desc')}</span>
            </div>
            <Button to={getStrategicPath(lang, 'cases')} variant="link">
              <span>{t('journeys.cases_bar.cta').replace(/\s*→\s*$/, '')}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </Reveal>
      </Container>
    </Section>
  );
};
