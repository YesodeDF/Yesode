import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight } from 'lucide-react';
import type { ClientBrand } from '../domain/ClientBrand';

interface ClientBrandItemProps {
  brand: ClientBrand;
}

export const ClientBrandItem: React.FC<ClientBrandItemProps> = ({ brand }) => {
  const { t } = useTranslation();
  const altText = t(brand.altKey, { defaultValue: brand.name });
  const ctaText = t(brand.ctaKey, { defaultValue: 'Conheça o projeto' });

  return (
    <div className="ys-client-brand-item">
      <a
        href={brand.href}
        target="_blank"
        rel="noopener noreferrer"
        className="ys-client-brand-link"
        aria-label={`${brand.name} — ${ctaText}`}
      >
        <span className="ys-client-brand-logo-wrap">
          <img
            src={brand.logos.light}
            alt={altText}
            width={brand.width}
            height={brand.height}
            loading="lazy"
            decoding="async"
            className="ys-client-brand-logo ys-client-brand-logo--light"
          />
          <img
            src={brand.logos.dark}
            alt=""
            aria-hidden="true"
            width={brand.width}
            height={brand.height}
            loading="lazy"
            decoding="async"
            className="ys-client-brand-logo ys-client-brand-logo--dark"
          />
        </span>

        <span className="ys-client-brand-cta">
          <span>{ctaText}</span>
          <ArrowUpRight size={14} strokeWidth={2} aria-hidden="true" />
        </span>
      </a>
    </div>
  );
};
