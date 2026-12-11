import React from 'react';
import { useTranslation } from 'react-i18next';
import { Accordion, Container, EditorialHeading, Section, type AccordionItem } from '@/design-system';
import './FAQ.css';

const FAQ_COUNT = 8;

export const FAQ: React.FC = () => {
  const { t } = useTranslation();

  const items: AccordionItem[] = Array.from({ length: FAQ_COUNT }, (_, i) => ({
    id: `faq-${i}`,
    question: t(`faq.items.${i}.q`),
    answer: t(`faq.items.${i}.a`),
  }));

  return (
    <Section surface="default" id="faq" ariaLabel={t('faq.eyebrow')}>
      <Container>
        <div className="ys-v2-faq__grid">
          <div className="ys-v2-faq__sticky">
            <EditorialHeading
              index="08"
              eyebrow={t('faq.eyebrow')}
              title={
                <>
                  {t('faq.title')}
                  <span className="ys-accent-highlight">{t('faq.title_highlight')}</span>
                  {t('faq.title_suffix')}
                </>
              }
              subtitle={t('faq.subtitle')}
            />
          </div>

          <Accordion items={items} defaultOpenIndex={0} />
        </div>
      </Container>
    </Section>
  );
};
