import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  variant?: ToastVariant;
  title: string;
  description?: string;
  hint?: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'variant' | 'title'>> {
  id: string;
  description?: string;
  hint?: string;
}

interface ToastContextValue {
  pushToast: (toast: ToastInput) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string, hint?: string) => void;
  warning: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { border: string; bg: string; accent: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    border: 'rgba(52, 211, 153, 0.45)',
    bg: '#0c1f1a',
    accent: 'var(--color-success)',
    Icon: CheckCircle2,
  },
  error: {
    border: 'rgba(248, 113, 113, 0.5)',
    bg: '#241114',
    accent: 'var(--color-danger)',
    Icon: XCircle,
  },
  warning: {
    border: 'rgba(251, 191, 36, 0.45)',
    bg: '#231c0d',
    accent: '#b45309',
    Icon: AlertTriangle,
  },
  info: {
    border: 'rgba(56, 189, 248, 0.45)',
    bg: '#0c1b29',
    accent: 'var(--accent-primary)',
    Icon: Info,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const variant: ToastVariant = input.variant || 'info';
      const duration = input.durationMs ?? (variant === 'error' ? 9000 : 5000);

      setToasts((prev) => [
        ...prev.slice(-3),
        {
          id,
          variant,
          title: input.title,
          description: input.description,
          hint: input.hint,
        },
      ]);

      if (duration > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, duration);
      }
    },
    [],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      pushToast,
      dismissToast,
      success: (title, description) => pushToast({ variant: 'success', title, description }),
      error: (title, description, hint) =>
        pushToast({ variant: 'error', title, description, hint }),
      warning: (title, description) => pushToast({ variant: 'warning', title, description }),
      info: (title, description) => pushToast({ variant: 'info', title, description }),
    }),
    [pushToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notificações"
        style={{
          position: 'fixed',
          top: '1rem',
          right: '1rem',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
          maxWidth: 'min(420px, calc(100vw - 2rem))',
          width: '100%',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((toast) => {
          const style = VARIANT_STYLES[toast.variant];
          const Icon = style.Icon;
          return (
            <div
              key={toast.id}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              style={{
                pointerEvents: 'auto',
                background: style.bg,
                border: `1px solid ${style.border}`,
                borderRadius: '12px',
                padding: '0.85rem 0.95rem',
                boxShadow: '0 14px 32px rgba(2, 6, 23, 0.55)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.65rem',
                color: 'var(--text-primary)',
              }}
            >
              <Icon size={18} color={style.accent} style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  {toast.title}
                </div>
                {toast.description && (
                  <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', marginTop: '0.2rem', lineHeight: 1.45 }}>
                    {toast.description}
                  </div>
                )}
                {toast.hint && (
                  <div style={{ fontSize: '0.75rem', color: style.accent, marginTop: '0.3rem', lineHeight: 1.4 }}>
                    {toast.hint}
                  </div>
                )}
              </div>
              <button
                type="button"
                aria-label="Fechar notificação"
                onClick={() => dismissToast(toast.id)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '2px',
                  flexShrink: 0,
                }}
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
