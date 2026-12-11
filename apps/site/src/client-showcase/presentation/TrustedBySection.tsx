import React from 'react';
import { useTranslation } from 'react-i18next';
import { CLIENT_BRANDS } from '../data/clientBrands';
import { ClientBrandItem } from './ClientBrandItem';
import './client-showcase.scss';

export const TrustedBySection: React.FC = () => {
  const { t } = useTranslation();

  if (CLIENT_BRANDS.length === 0) {
    return null;
  }

  const isSingle = CLIENT_BRANDS.length === 1;

  return (
    <section
      className="ys-client-showcase"
      aria-labelledby="trusted-by-heading"
    >
      <div className="container">
        <div className="ys-client-showcase-inner">
          <h2 id="trusted-by-heading" className="ys-client-showcase-heading">
            {t('client_showcase.heading')}
          </h2>

          <div
            className={`ys-client-showcase-grid ${
              isSingle ? 'ys-client-showcase-grid--single' : ''
            }`}
          >
            {CLIENT_BRANDS.map((brand) => (
              <ClientBrandItem key={brand.id} brand={brand} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
