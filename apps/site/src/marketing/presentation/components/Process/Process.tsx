import React from 'react';
import { useTranslation } from 'react-i18next';
import { Container, EditorialHeading, Reveal, Section } from '@/design-system';
import './Process.css';

const PHASES = ['01', '02', '03', '04'];

export const Process: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Section surface="sand" id="process" ariaLabel={t('process.eyebrow')}>
      <Container>
        <EditorialHeading
          index="06"
          eyebrow={t('process.eyebrow')}
          title={
            <>
              {t('process.title')}
              <span className="ys-accent-highlight">{t('process.title_highlight')}</span>
              {t('process.title_suffix')}
            </>
          }
          subtitle={t('process.subtitle')}
        />

        <div className="ys-v2-timeline" role="list">
          {PHASES.map((phase, i) => (
            <Reveal key={phase} delayMs={i * 55}>
              <article role="listitem" className="ys-v2-step">
                <div className="ys-v2-step__head">
                  <span className="ys-v2-step__num">{phase}</span>
                  <span className="ys-v2-step__duration">
                    {t(`process.phases.${i}.duration`)}
                  </span>
                </div>

                <h3 className="ys-v2-step__title">{t(`process.phases.${i}.title`)}</h3>
                <p className="ys-v2-step__desc">{t(`process.phases.${i}.desc`)}</p>

                <ul className="ys-v2-step__deliverables">
                  <li>{t(`process.phases.${i}.deliverables.0`)}</li>
                  <li>{t(`process.phases.${i}.deliverables.1`)}</li>
                  <li>{t(`process.phases.${i}.deliverables.2`)}</li>
                </ul>
              </article>
            </Reveal>
          ))}
        </div>
      </Container>
    </Section>
  );
};
