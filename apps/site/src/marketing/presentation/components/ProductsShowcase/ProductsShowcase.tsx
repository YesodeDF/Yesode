import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'primereact/button';
import { CheckCircle2, ExternalLink, Sparkles, Layers, ArrowUpRight, Wrench, QrCode, Video, Smile } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { getServicePath, getToolPath, normalizeLang } from '@yesode/shared/i18n/routes';
import { trackEvent } from '@yesode/shared/telemetry';
import { ShinyText, SpotlightCard } from '@yesode/shared/reactbits';
import './ProductsShowcase.scss';

export interface ProductsShowcaseProps {
  labsBaseUrl?: string;
}

export const ProductsShowcase: React.FC<ProductsShowcaseProps> = ({ labsBaseUrl }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lang = 'pt' } = useParams<{ lang: string }>();
  const normalizedLang = normalizeLang(lang);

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
    <section className="ys-products ys-section" id="products" aria-label={t('products.eyebrow')}>
      <div className="container">
        <div className="ys-products-head">
          <span className="ys-eyebrow"><ShinyText>{t('products.eyebrow')}</ShinyText></span>
          <h2 className="ys-section-title">
            {t('products.title')}
            <span className="gradient-text-gold">{t('products.title_highlight')}</span>
            {t('products.title_suffix')}
          </h2>
          <p className="ys-section-subtitle">
            {t('products.subtitle')}
          </p>
        </div>

        <div className="ys-products-grid">
          {/* Main Product Card */}
          <SpotlightCard className="ys-product-card">
            <div className="ys-product-body">
              <div className="ys-product-header">
                <div className="ys-product-badge">
                  <span className="ys-badge-dot" />
                  {t('products.badge_live')}
                </div>
              </div>

              <h3 className="ys-product-title">{t('products.item_1.title')}</h3>
              <div className="ys-product-tagline">{t('products.item_1.tagline')}</div>
              <p className="ys-product-desc">{t('products.item_1.desc')}</p>

              <ul className="ys-product-features">
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.25} />
                  <span>{t('products.item_1.features.0')}</span>
                </li>
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.25} />
                  <span>{t('products.item_1.features.1')}</span>
                </li>
                <li>
                  <CheckCircle2 size={16} strokeWidth={2.25} />
                  <span>{t('products.item_1.features.2')}</span>
                </li>
              </ul>
            </div>

            <div className="ys-product-footer">
              <span className="ys-product-stack">
                {t('products.item_1.stack')}
              </span>
              <Button
                className="p-button-primary"
                onClick={() =>
                  handleProductClick('yesode_hub', getServicePath(normalizedLang, 'devops'))
                }
              >
                <span>{t('products.item_1.cta')}</span>
                <ExternalLink size={15} strokeWidth={2.25} />
              </Button>
            </div>
          </SpotlightCard>

          {/* Coming Soon / Roadmap Card */}
          <SpotlightCard className="ys-product-card--coming-soon">
            <div>
              <div className="ys-product-header">
                <div className="ys-product-badge-coming">
                  <Sparkles size={13} strokeWidth={2} />
                  {t('products.badge_coming_soon')}
                </div>
              </div>

              <div className="ys-coming-icon">
                <Layers size={22} strokeWidth={2} />
              </div>

              <h3 className="ys-coming-title">{t('products.coming_soon.title')}</h3>
              <p className="ys-coming-desc">{t('products.coming_soon.desc')}</p>
            </div>

            <div className="ys-coming-footer">
              <span className="ys-coming-tag">{t('products.coming_soon.tag')}</span>
              <Button
                className="p-button-outlined"
                style={{ fontSize: '0.8125rem', padding: '0.5rem 1rem' }}
                onClick={() => navigateToLabs('labs_roadmap')}
              >
                <span>{t('products.coming_soon.cta')}</span>
                <ArrowUpRight size={14} strokeWidth={2} />
              </Button>
            </div>
          </SpotlightCard>

          {/* New Free Tools Spotlight Card */}
          <SpotlightCard className="ys-product-card">
            <div className="ys-product-body">
              <div className="ys-product-header">
                <div className="ys-product-badge" style={{ background: 'rgba(226, 132, 19, 0.15)', color: '#E28413' }}>
                  <Wrench size={13} strokeWidth={2.5} />
                  {t('products.free_badge')}
                </div>
              </div>

              <h3 className="ys-product-title">{t('products.free_title')}</h3>
              <div className="ys-product-tagline">{t('products.free_tagline')}</div>
              <p className="ys-product-desc">
                {t('products.free_desc')}
              </p>

              <ul className="ys-product-features">
                <li>
                  <QrCode size={16} strokeWidth={2.25} />
                  <span>{t('products.free_feat_1')}</span>
                </li>
                <li>
                  <Video size={16} strokeWidth={2.25} />
                  <span>{t('products.free_feat_2')}</span>
                </li>
                <li>
                  <Smile size={16} strokeWidth={2.25} />
                  <span>{t('products.free_feat_3')}</span>
                </li>
              </ul>
            </div>

            <div className="ys-product-footer">
              <span className="ys-product-stack">{t('products.free_stack')}</span>
              <Button
                className="p-button-primary"
                onClick={() => navigateToLabs('free_tools')}
              >
                <span>{t('products.free_cta')}</span>
                <ArrowUpRight size={15} strokeWidth={2.25} />
              </Button>
            </div>
          </SpotlightCard>
        </div>
      </div>
    </section>
  );
};
