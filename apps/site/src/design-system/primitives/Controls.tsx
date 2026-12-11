import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { ToastMessage } from './useToast';
import './primitives.css';

/* ==================== INPUT ==================== */

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: React.ReactNode;
  error?: string;
  id: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  icon,
  error,
  id,
  className = '',
  ...rest
}) => {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={`ys-ds-field ${error ? 'ys-ds-field--error' : ''} ${className}`.trim()}>
      <label className="ys-ds-field__label" htmlFor={id}>
        {icon}
        <span>{label}</span>
      </label>
      <input
        {...rest}
        id={id}
        className="ys-ds-input"
        aria-invalid={!!error}
        aria-describedby={errorId}
      />
      {error && (
        <span id={errorId} className="ys-ds-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
};

/* ==================== ACCORDION ==================== */

export interface AccordionItem {
  id?: string;
  question: string;
  answer: string;
}

export const Accordion: React.FC<{
  items: AccordionItem[];
  defaultOpenIndex?: number | null;
  className?: string;
}> = ({ items, defaultOpenIndex = 0, className = '' }) => {
  const [openIndex, setOpenIndex] = useState<number | null>(defaultOpenIndex);

  return (
    <div className={`ys-ds-accordion ${className}`.trim()}>
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        const panelId = item.id ? `${item.id}-panel` : `ys-acc-panel-${idx}`;
        const triggerId = item.id ? `${item.id}-trigger` : `ys-acc-trigger-${idx}`;

        return (
          <div
            key={item.id ?? `${item.question}-${idx}`}
            className={`ys-ds-accordion__item ${isOpen ? 'ys-ds-accordion__item--open' : ''}`}
          >
            <button
              id={triggerId}
              type="button"
              className="ys-ds-accordion__trigger"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenIndex(isOpen ? null : idx)}
            >
              <span>{item.question}</span>
              <span className="ys-ds-accordion__icon" aria-hidden="true">
                <Plus size={16} strokeWidth={2.2} />
              </span>
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className="ys-ds-accordion__panel"
            >
              <div className="ys-ds-accordion__inner">
                <p className="ys-ds-accordion__body">{item.answer}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ==================== TOAST ==================== */

export const ToastRegion: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div className="ys-ds-toast-region" role="status" aria-live="polite" aria-atomic="true">
      {toasts.map((toast) => (
        <div key={toast.id} className={`ys-ds-toast ys-ds-toast--${toast.severity}`}>
          <div>
            <strong className="ys-ds-toast__title">{toast.summary}</strong>
            <p className="ys-ds-toast__detail">{toast.detail}</p>
          </div>
          <button
            type="button"
            className="ys-ds-toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Close notification"
          >
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
};
