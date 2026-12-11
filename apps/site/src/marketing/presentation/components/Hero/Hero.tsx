import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { scrollToSection, trackEvent } from '@yesode/shared/telemetry';
import { Button, Container, Section } from '@/design-system';
import './Hero.css';

export const Hero: React.FC = () => {
  const { t } = useTranslation();

  const handlePrimary = () => {
    trackEvent('cta_hero_primary_click');
    scrollToSection('contact');
  };

  const handleSecondary = () => {
    trackEvent('cta_hero_secondary_click', { target: 'cases' });
    scrollToSection('cases');
  };

  const pillars = [
    { val: t('hero.metric_1_val'), label: t('hero.metric_1_label') },
    { val: t('hero.metric_2_val'), label: t('hero.metric_2_label') },
    { val: t('hero.metric_3_val'), label: t('hero.metric_3_label') },
    { val: t('hero.metric_4_val'), label: t('hero.metric_4_label') },
  ];

  const disciplines = [
    { code: '01', name: t('service_pages.architecture.breadcrumb') },
    { code: '02', name: t('service_pages.modernization.breadcrumb') },
    { code: '03', name: t('service_pages.integration.breadcrumb') },
    { code: '04', name: t('service_pages.automation.breadcrumb') },
  ];

  return (
    <Section surface="default" spacing="none" className="ys-v2-hero">
      <Container>
        <div className="ys-v2-hero__grid">
          <div className="ys-v2-hero__copy">
            <span className="ys-v2-hero__eyebrow">YESODE ENGINEERING</span>

            <h1 className="ys-v2-hero__title">
              {t('hero.title_1')}{' '}
              <span className="ys-v2-hero__title-accent">{t('hero.title_2')}</span>
            </h1>

            <p className="ys-v2-hero__subtitle">{t('hero.subtitle')}</p>

            <div className="ys-v2-hero__actions">
              <Button variant="editorial" size="lg" onClick={handlePrimary}>
                <span>{t('hero.cta_primary')}</span>
                <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />
              </Button>
              <Button variant="secondary" size="lg" onClick={handleSecondary}>
                <span>{t('hero.cta_secondary')}</span>
                <ArrowUpRight size={17} strokeWidth={2} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <aside className="ys-v2-hero__aside" aria-label={t('pillars.eyebrow')}>
            <span className="ys-v2-hero__aside-label">DISCOVERY · ARCHITECTURE · DELIVERY</span>
            <ul className="ys-v2-hero__aside-list">
              {disciplines.map((item) => (
                <li key={item.code}>
                  <span>{item.name}</span>
                  <span className="ys-v2-hero__aside-num">{item.code}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>

        <div className="ys-v2-hero__pillars">
          {pillars.map((item) => (
            <div key={item.val} className="ys-v2-hero__pillar">
              <span className="ys-v2-hero__pillar-val">{item.val}</span>
              <span className="ys-v2-hero__pillar-label">{item.label}</span>
            </div>
          ))}
        </div>
      </Container>
    </Section>
  );
};
