import React from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Compass, Hammer, PenTool } from 'lucide-react';
import { Container, EditorialHeading, Reveal, Section } from '@/design-system';
import './Process.css';

const PHASES = [
  { icon: Compass, phase: '01' },
  { icon: PenTool, phase: '02' },
  { icon: Hammer, phase: '03' },
  { icon: Activity, phase: '04' },
];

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
          {PHASES.map((step, i) => {
            const Icon = step.icon;
            return (
              <Reveal key={step.phase} delayMs={i * 65} className="ys-v2-step">
                <div role="listitem" className="ys-v2-step">
                  <div className="ys-v2-step__marker">
                    <span className="ys-v2-step__dot" aria-hidden="true">
                      <Icon size={17} strokeWidth={2.2} />
                    </span>
                    <span className="ys-v2-step__num">{step.phase}</span>
                  </div>

                  <div className="ys-v2-step__card">
                    <span className="ys-v2-step__duration">
                      {t(`process.phases.${i}.duration`)}
                    </span>
                    <h3 className="ys-v2-step__title">{t(`process.phases.${i}.title`)}</h3>
                    <p className="ys-v2-step__desc">{t(`process.phases.${i}.desc`)}</p>

                    <ul className="ys-v2-step__deliverables">
                      <li>{t(`process.phases.${i}.deliverables.0`)}</li>
                      <li>{t(`process.phases.${i}.deliverables.1`)}</li>
                      <li>{t(`process.phases.${i}.deliverables.2`)}</li>
                    </ul>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </Section>
  );
};
