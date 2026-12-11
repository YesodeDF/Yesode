import React from 'react';
import { Link } from 'react-router-dom';
import './primitives.css';

export type ButtonVariant = 'primary' | 'editorial' | 'secondary' | 'inverse' | 'ghost' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface BaseButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  className?: string;
  children: React.ReactNode;
}

type NativeButtonProps = BaseButtonProps &
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: undefined;
    href?: undefined;
  };

type RouterLinkButtonProps = BaseButtonProps & {
  to: string;
  href?: undefined;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
  'aria-label'?: string;
};

type AnchorButtonProps = BaseButtonProps &
  React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    to?: undefined;
  };

export type ButtonProps = NativeButtonProps | RouterLinkButtonProps | AnchorButtonProps;

export const Button: React.FC<ButtonProps> = (props) => {
  const {
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    className = '',
    children,
  } = props;

  const classes = [
    'ys-ds-btn',
    `ys-ds-btn--${variant}`,
    size !== 'md' ? `ys-ds-btn--${size}` : '',
    fullWidth ? 'ys-ds-btn--full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if ('to' in props && typeof props.to === 'string') {
    const { to, onClick, 'aria-label': ariaLabel } = props;
    return (
      <Link to={to} className={classes} onClick={onClick} aria-label={ariaLabel}>
        {children}
      </Link>
    );
  }

  if ('href' in props && typeof props.href === 'string') {
    const {
      variant: _v,
      size: _s,
      fullWidth: _f,
      loading: _l,
      className: _c,
      children: _ch,
      ...anchorProps
    } = props;
    return (
      <a {...anchorProps} className={classes}>
        {children}
      </a>
    );
  }

  const {
    variant: _v,
    size: _s,
    fullWidth: _f,
    loading: _l,
    className: _c,
    children: _ch,
    disabled,
    type = 'button',
    ...buttonProps
  } = props;

  return (
    <button
      {...buttonProps}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={classes}
    >
      {children}
      {loading && <span className="ys-ds-btn__spinner" aria-hidden="true" />}
    </button>
  );
};
