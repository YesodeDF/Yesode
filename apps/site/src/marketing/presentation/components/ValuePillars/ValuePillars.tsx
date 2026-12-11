import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Plus } from 'lucide-react';
import {
  getServicePath,
  normalizeLang,
  type ServiceSlug,
} from '@yesode/shared/i18n/routes';
import { Container, EditorialHeading, Section } from '@/design-system';
import './ValuePillars.css';

interface ExpertiseItem {
  index: number;
  num: string;
  slug: ServiceSlug;
}

const EXPERTISE_ITEMS: ExpertiseItem[] = [
  { index: 0, num: '01', slug: 'architecture' },
  { index: 2, num: '02', slug: 'custom_software' },
  { index: 5, num: '03', slug: 'modernization' },
  { index: 3, num: '04', slug: 'integration' },
  { index: 1, num: '05', slug: 'automation' },
  { index: 4, num: '06', slug: 'devops' },
];

export const ValuePillars: React.FC = () => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const [activeNum, setActiveNum] = useState<string>('01');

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

        <div className="ys-v2-expertise">
          {EXPERTISE_ITEMS.map((item) => {
            const isOpen = activeNum === item.num;
            const target = getServicePath(lang, item.slug);
            const panelId = `expertise-panel-${item.slug}`;

            return (
              <div
                key={item.slug}
                className={`ys-v2-expertise__row ${isOpen ? 'ys-v2-expertise__row--active' : ''}`}
              >
                <button
                  type="button"
                  className="ys-v2-expertise__trigger"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setActiveNum(isOpen ? '' : item.num)}
                >
                  <span className="ys-v2-expertise__num">{item.num}</span>
                  <div className="ys-v2-expertise__heading">
                    <h3 className="ys-v2-expertise__title">
                      {t(`pillars.items.${item.index}.title`)}
                    </h3>
                    <span className="ys-v2-expertise__tag">
                      {t(`pillars.items.${item.index}.tag`)}
                    </span>
                  </div>
                  <span className="ys-v2-expertise__toggle" aria-hidden="true">
                    <Plus size={16} strokeWidth={2.2} />
                  </span>
                </button>

                <div
                  id={panelId}
                  className="ys-v2-expertise__panel"
                  hidden={!isOpen}
                >
                  <div className="ys-v2-expertise__copy">
                    <span className="ys-v2-expertise__semantic">
                      {t(`pillars.items.${item.index}.semantic`)}
                    </span>
                    <p className="ys-v2-expertise__desc">
                      {t(`pillars.items.${item.index}.desc`)}
                    </p>
                  </div>
                  <Link to={target} className="ys-v2-expertise__link">
                    <span>{t(`service_pages.${item.slug}.breadcrumb`)}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </Container>
    </Section>
  );
};
