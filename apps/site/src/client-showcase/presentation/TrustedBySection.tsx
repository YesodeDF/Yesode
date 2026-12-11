import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight } from 'lucide-react';
import { useTheme } from '@yesode/shared/theme';
import { Container, Section } from '@/design-system';
import { CLIENT_BRANDS } from '../data/clientBrands';
import './client-showcase.css';

export const TrustedBySection: React.FC = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  if (CLIENT_BRANDS.length === 0) return null;

  return (
    <Section
      surface="elevated"
      spacing="compact"
      ariaLabelledBy="trusted-by-heading"
      className="ys-v2-trust"
    >
      <Container>
        <div className="ys-v2-trust__inner">
          <h2 id="trusted-by-heading" className="ys-v2-trust__label">
            {t('client_showcase.heading')}
          </h2>

          <div className="ys-v2-trust__brands">
            {CLIENT_BRANDS.map((brand) => {
              const logoSrc = theme === 'dark' ? brand.logos.dark : brand.logos.light;
              return (
                <a
                  key={brand.id}
                  href="#moven-case"
                  className="ys-v2-trust__item"
                  aria-label={`${brand.name} — ${t('visual_v2.moven.badge')}`}
                >
                  <img
                    src={logoSrc}
                    alt={t(brand.altKey, { defaultValue: brand.name })}
                    width={brand.width}
                    height={brand.height}
                    loading="lazy"
                    decoding="async"
                    className="ys-v2-trust__logo"
                  />
                  <span className="ys-v2-trust__meta">
                    <span>Case</span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </Container>
    </Section>
  );
};
