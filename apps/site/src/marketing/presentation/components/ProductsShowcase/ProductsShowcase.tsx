import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  QrCode,
  Smile,
  Sparkles,
  Video,
  Wrench,
} from 'lucide-react';
import { getServicePath, getToolPath, normalizeLang } from '@yesode/shared/i18n/routes';
import { trackEvent } from '@yesode/shared/telemetry';
import {
  Badge,
  Button,
  Container,
  EditorialHeading,
  Reveal,
  Section,
  SpotlightCard,
} from '@/design-system';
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
            <SpotlightCard>
              <article className="ys-v2-eco-card">
                <div>
                  <Badge variant="accent">{t('products.badge_live')}</Badge>
                </div>
                <h3 className="ys-v2-eco-card__title">{t('products.item_1.title')}</h3>
                <div className="ys-v2-eco-card__tagline">{t('products.item_1.tagline')}</div>
                <p className="ys-v2-eco-card__desc">{t('products.item_1.desc')}</p>

                <ul className="ys-v2-eco-card__list">
                  <li>
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.item_1.features.0')}</span>
                  </li>
                  <li>
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.item_1.features.1')}</span>
                  </li>
                  <li>
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.item_1.features.2')}</span>
                  </li>
                </ul>

                <div className="ys-v2-eco-card__footer">
                  <span className="ys-v2-eco-card__stack">{t('products.item_1.stack')}</span>
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={() =>
                      handleProductClick('yesode_hub', getServicePath(normalizedLang, 'devops'))
                    }
                  >
                    <span>{t('products.item_1.cta')}</span>
                    <ExternalLink size={15} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            </SpotlightCard>
          </Reveal>

          <Reveal delayMs={70}>
            <SpotlightCard>
              <article className="ys-v2-eco-card">
                <div>
                  <Badge variant="neutral">
                    <Sparkles size={12} aria-hidden="true" />
                    <span>{t('products.badge_coming_soon')}</span>
                  </Badge>
                </div>
                <h3 className="ys-v2-eco-card__title">{t('products.coming_soon.title')}</h3>
                <div className="ys-v2-eco-card__tagline">
                  <Layers size={13} style={{ display: 'inline', marginRight: 6 }} aria-hidden="true" />
                  {t('products.coming_soon.tag')}
                </div>
                <p className="ys-v2-eco-card__desc">{t('products.coming_soon.desc')}</p>

                <div className="ys-v2-eco-card__footer">
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => navigateToLabs('labs_roadmap')}
                  >
                    <span>{t('products.coming_soon.cta')}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            </SpotlightCard>
          </Reveal>

          <Reveal delayMs={140}>
            <SpotlightCard>
              <article className="ys-v2-eco-card">
                <div>
                  <Badge variant="accent">
                    <Wrench size={12} aria-hidden="true" />
                    <span>{t('products.free_badge')}</span>
                  </Badge>
                </div>
                <h3 className="ys-v2-eco-card__title">{t('products.free_title')}</h3>
                <div className="ys-v2-eco-card__tagline">{t('products.free_tagline')}</div>
                <p className="ys-v2-eco-card__desc">{t('products.free_desc')}</p>

                <ul className="ys-v2-eco-card__list">
                  <li>
                    <QrCode size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.free_feat_1')}</span>
                  </li>
                  <li>
                    <Video size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.free_feat_2')}</span>
                  </li>
                  <li>
                    <Smile size={15} strokeWidth={2.2} aria-hidden="true" />
                    <span>{t('products.free_feat_3')}</span>
                  </li>
                </ul>

                <div className="ys-v2-eco-card__footer">
                  <span className="ys-v2-eco-card__stack">{t('products.free_stack')}</span>
                  <Button
                    variant="primary"
                    fullWidth
                    onClick={() => navigateToLabs('free_tools')}
                  >
                    <span>{t('products.free_cta')}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            </SpotlightCard>
          </Reveal>
        </div>
      </Container>
    </Section>
  );
};
