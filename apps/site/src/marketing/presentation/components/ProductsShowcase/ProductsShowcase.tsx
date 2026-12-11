import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import { getServicePath, getToolPath, normalizeLang } from '@yesode/shared/i18n/routes';
import { trackEvent } from '@yesode/shared/telemetry';
import { Button, Container, EditorialHeading, Reveal, Section } from '@/design-system';
import './ProductsShowcase.css';

export interface ProductsShowcaseProps {
  labsBaseUrl?: string;
}

export const ProductsShowcase: React.FC<ProductsShowcaseProps> = ({ labsBaseUrl }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const normalizedLang = normalizeLang(rawLang);

  const navigateToLabs = (productName: string) => {
    trackEvent('cta_hero_secondary_click', { target: `product_${productName}` });
    if (labsBaseUrl) {
      window.location.assign(`${labsBaseUrl.replace(/\/+$/, '')}/${normalizedLang}`);
      return;
    }
    navigate(getToolPath(normalizedLang));
  };

  const handleProductClick = (productName: string, targetPath: string) => {
    trackEvent('cta_hero_secondary_click', { target: `product_${productName}` });
    navigate(targetPath);
  };

  return (
    <Section surface="contrast" id="products" ariaLabel={t('products.eyebrow')}>
      <Container>
        <EditorialHeading
          index="07"
          eyebrow={t('products.eyebrow')}
          title={
            <>
              {t('products.title')}
              <span className="ys-accent-highlight">{t('products.title_highlight')}</span>
              {t('products.title_suffix')}
            </>
          }
          subtitle={t('products.subtitle')}
        />

        <div className="ys-v2-eco__grid">
          <Reveal>
            <article className="ys-v2-eco-card">
              <span className="ys-v2-eco-card__kicker">{t('products.badge_live')}</span>
              <h3 className="ys-v2-eco-card__title">{t('products.item_1.title')}</h3>
              <div className="ys-v2-eco-card__tagline">{t('products.item_1.tagline')}</div>
              <p className="ys-v2-eco-card__desc">{t('products.item_1.desc')}</p>

              <ul className="ys-v2-eco-card__list">
                <li>{t('products.item_1.features.0')}</li>
                <li>{t('products.item_1.features.1')}</li>
                <li>{t('products.item_1.features.2')}</li>
              </ul>

              <div className="ys-v2-eco-card__footer">
                <span className="ys-v2-eco-card__stack">{t('products.item_1.stack')}</span>
                <Button
                  variant="primary"
                  onClick={() =>
                    handleProductClick('yesode_hub', getServicePath(normalizedLang, 'devops'))
                  }
                >
                  <span>{t('products.item_1.cta')}</span>
                  <ExternalLink size={15} aria-hidden="true" />
                </Button>
              </div>
            </article>
          </Reveal>

          <Reveal delayMs={60}>
            <article className="ys-v2-eco-card">
              <span className="ys-v2-eco-card__kicker">{t('products.badge_coming_soon')}</span>
              <h3 className="ys-v2-eco-card__title">{t('products.coming_soon.title')}</h3>
              <div className="ys-v2-eco-card__tagline">{t('products.coming_soon.tag')}</div>
              <p className="ys-v2-eco-card__desc">{t('products.coming_soon.desc')}</p>

              <div className="ys-v2-eco-card__footer">
                <Button variant="secondary" onClick={() => navigateToLabs('labs_roadmap')}>
                  <span>{t('products.coming_soon.cta')}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Button>
              </div>
            </article>
          </Reveal>

          <Reveal delayMs={120}>
            <article className="ys-v2-eco-card">
              <span className="ys-v2-eco-card__kicker">{t('products.free_badge')}</span>
              <h3 className="ys-v2-eco-card__title">{t('products.free_title')}</h3>
              <div className="ys-v2-eco-card__tagline">{t('products.free_tagline')}</div>
              <p className="ys-v2-eco-card__desc">{t('products.free_desc')}</p>

              <ul className="ys-v2-eco-card__list">
                <li>{t('products.free_feat_1')}</li>
                <li>{t('products.free_feat_2')}</li>
                <li>{t('products.free_feat_3')}</li>
              </ul>

              <div className="ys-v2-eco-card__footer">
                <span className="ys-v2-eco-card__stack">{t('products.free_stack')}</span>
                <Button variant="primary" onClick={() => navigateToLabs('free_tools')}>
                  <span>{t('products.free_cta')}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Button>
              </div>
            </article>
          </Reveal>
        </div>
      </Container>
    </Section>
  );
};
