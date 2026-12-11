import React from 'react';
import './primitives.css';

export type SurfaceType = 'default' | 'elevated' | 'sand' | 'contrast' | 'navy' | 'brand';

export const Container: React.FC<{
  size?: 'default' | 'editorial' | 'prose';
  className?: string;
  children: React.ReactNode;
}> = ({ size = 'default', className = '', children }) => (
  <div
    className={[
      'ys-ds-container',
      size !== 'default' ? `ys-ds-container--${size}` : '',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {children}
  </div>
);

export const Section: React.FC<{
  surface?: SurfaceType;
  spacing?: 'default' | 'compact' | 'none';
  id?: string;
  className?: string;
  ariaLabelledBy?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}> = ({
  surface = 'default',
  spacing = 'default',
  id,
  className = '',
  ariaLabelledBy,
  ariaLabel,
  children,
}) => (
  <section
    id={id}
    data-surface={surface}
    aria-labelledby={ariaLabelledBy}
    aria-label={ariaLabel}
    className={[
      'ys-ds-section',
      spacing !== 'default' ? `ys-ds-section--${spacing}` : '',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {children}
  </section>
);

export const EditorialHeading: React.FC<{
  index?: string;
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  align?: 'left' | 'center';
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  className?: string;
}> = ({
  index,
  eyebrow,
  title,
  subtitle,
  align = 'left',
  as: HeadingTag = 'h2',
  id,
  className = '',
}) => (
  <header
    className={[
      'ys-ds-heading',
      align === 'center' ? 'ys-ds-heading--center' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {(index || eyebrow) && (
      <span className="ys-ds-heading__label">
        <span className="ys-ds-heading__rule" aria-hidden="true" />
        {index && <span className="ys-ds-heading__index">{index} /</span>}
        {eyebrow && <span>{eyebrow}</span>}
      </span>
    )}
    <HeadingTag id={id} className="ys-ds-heading__title">
      {title}
    </HeadingTag>
    {subtitle && <p className="ys-ds-heading__subtitle">{subtitle}</p>}
  </header>
);

export const Card: React.FC<{
  variant?: 'flat' | 'subtle' | 'elevated';
  interactive?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ variant = 'flat', interactive = false, className = '', children }) => (
  <div
    className={[
      'ys-ds-card',
      variant !== 'flat' ? `ys-ds-card--${variant}` : '',
      interactive ? 'ys-ds-card--interactive' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {children}
  </div>
);

export const Badge: React.FC<{
  variant?: 'neutral' | 'accent' | 'inverse';
  className?: string;
  children: React.ReactNode;
}> = ({ variant = 'neutral', className = '', children }) => (
  <span className={`ys-ds-badge ys-ds-badge--${variant} ${className}`.trim()}>{children}</span>
);

export const Divider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <hr className={`ys-ds-divider ${className}`.trim()} />
);
