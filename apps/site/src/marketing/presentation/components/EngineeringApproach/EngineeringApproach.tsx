import React from 'react';
import { useTranslation } from 'react-i18next';
import { Target, Users, Zap } from 'lucide-react';
import { Container, EditorialHeading, Reveal, Section } from '@/design-system';
import './EngineeringApproach.css';

const STATS = [{ icon: Zap }, { icon: Target }, { icon: Users }];

export const EngineeringApproach: React.FC = () => {
  const { t } = useTranslation();

  return (
    <Section surface="default" id="approach">
      <Container>
        <div className="ys-v2-approach__grid">
          <div className="ys-v2-approach__body">
            <EditorialHeading
              index="05"
              eyebrow={t('approach.eyebrow')}
              title={
                <>
                  {t('approach.title')}
                  <span className="ys-accent-highlight">{t('approach.title_highlight')}</span>
                  {t('approach.title_suffix')}
                </>
              }
            />

            <p className="ys-v2-approach__paragraph">{t('approach.text_1')}</p>
            <p className="ys-v2-approach__paragraph ys-v2-approach__paragraph--muted">
              {t('approach.text_2')}
            </p>

            <blockquote className="ys-v2-approach__quote">
              <span className="ys-v2-approach__quote-tag">{t('approach.quote_tag')}</span>
              <p>{t('approach.quote_text')}</p>
            </blockquote>
          </div>

          <Reveal className="ys-v2-approach__stats">
            {STATS.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={index} className="ys-v2-approach__stat">
                  <span className="ys-v2-approach__stat-icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={2} />
                  </span>
                  <div>
                    <div className="ys-v2-approach__stat-val">
                      {t(`approach.stats.${index}.value`)}
                    </div>
                    <div className="ys-v2-approach__stat-label">
                      {t(`approach.stats.${index}.label`)}
                    </div>
                    <p className="ys-v2-approach__stat-desc">
                      {t(`approach.stats.${index}.desc`)}
                    </p>
                  </div>
                </div>
              );
            })}
          </Reveal>
        </div>
      </Container>
    </Section>
  );
};
