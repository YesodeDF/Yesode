import React from 'react';

export interface BrandLogoProps {
  variant?: 'wordmark' | 'mark' | 'amber-mark';
  surface?: 'light' | 'dark' | 'auto';
  height?: number | string;
  alt?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Shared brand logo component for Site, Portal, Labs, and Console.
 * Uses the official /brand/*.png assets and adapts cleanly to light and dark surfaces.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'wordmark',
  surface = 'auto',
  height = 32,
  alt = 'Yesode',
  className,
  style,
}) => {
  if (variant === 'amber-mark') {
    return (
      <img
        src="/brand/yesode-mark-amber.png"
        alt={alt}
        className={className}
        style={{
          height,
          width: height,
          objectFit: 'contain',
          borderRadius: '8px',
          display: 'block',
          ...style,
        }}
      />
    );
  }

  if (variant === 'mark') {
    const src =
      surface === 'dark' ? '/brand/yesode-mark-navy.png' : '/brand/yesode-mark-light.png';
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        style={{
          height,
          width: 'auto',
          objectFit: 'contain',
          borderRadius: surface === 'dark' ? '8px' : undefined,
          display: 'block',
          ...style,
        }}
      />
    );
  }

  // Wordmark (horizontal) — keeps crisp cream backdrop when rendered on dark surfaces
  const isDarkSurface = surface === 'dark';
  return (
    <span
      className={className ? `ys-brand-logo-wrap ${className}` : 'ys-brand-logo-wrap'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: '8px',
        background: isDarkSurface ? '#FBF5F3' : undefined,
        padding: isDarkSurface ? '0.25rem 0.5rem' : undefined,
        ...style,
      }}
    >
      <img
        src="/brand/yesode-logo-horizontal.png"
        alt={alt}
        style={{
          height,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </span>
  );
};
