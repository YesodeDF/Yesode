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
 * Uses the unified official /brand/yesode-mark-light.png icon across all applications.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'wordmark',
  surface = 'auto',
  height = 32,
  alt = 'Yesode',
  className,
  style,
}) => {
  const numericHeight = typeof height === 'number' ? height : 32;
  const isDarkSurface = surface === 'dark';

  const markEl = (
    <span
      className="ys-brand-mark-badge"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '8px',
        background: isDarkSurface ? '#FBF5F2' : undefined,
        padding: isDarkSurface ? '3px' : undefined,
      }}
    >
      <img
        src="/brand/yesode-mark-light.png"
        alt={variant === 'wordmark' ? '' : alt}
        aria-hidden={variant === 'wordmark' ? true : undefined}
        style={{
          height: numericHeight,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
        }}
      />
    </span>
  );

  if (variant === 'mark' || variant === 'amber-mark') {
    return (
      <span
        className={className ? `ys-brand-logo-wrap ${className}` : 'ys-brand-logo-wrap'}
        style={{ display: 'inline-flex', alignItems: 'center', ...style }}
      >
        {markEl}
      </span>
    );
  }

  return (
    <span
      className={className ? `ys-brand-logo-wrap ${className}` : 'ys-brand-logo-wrap'}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.55rem',
        ...style,
      }}
    >
      {markEl}
      <span
        style={{
          fontWeight: 800,
          fontSize: `${Math.max(18, Math.round(numericHeight * 0.64))}px`,
          letterSpacing: '-0.04em',
          lineHeight: 1,
          color: isDarkSurface ? '#FBF5F2' : 'var(--brand-ink, var(--headings, #000022))',
        }}
      >
        yesode<span style={{ color: '#E28413' }}>.</span>
      </span>
    </span>
  );
};
