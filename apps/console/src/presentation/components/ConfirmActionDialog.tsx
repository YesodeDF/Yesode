import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmActionDialogProps {
  open: boolean;
  title: string;
  description: string;
  details?: Array<{ label: string; value: string }>;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}

export const ConfirmActionDialog: React.FC<ConfirmActionDialogProps> = ({
  open,
  title,
  description,
  details = [],
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
  children,
}) => {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="ys-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ys-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="ys-modal-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={18} color={variant === 'danger' ? 'var(--color-danger)' : '#b45309'} />
            <h2 id="ys-confirm-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label={cancelLabel}
            disabled={loading}
            onClick={onCancel}
            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.25rem' }}
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5, margin: '0.75rem 0 1rem' }}>
          {description}
        </p>

        {details.length > 0 && (
          <div className="ys-card-elevated" style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {details.map((d) => (
              <div key={d.label} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>{d.label}</span>
                <strong style={{ color: 'var(--text-primary)', textAlign: 'right' }}>{d.value}</strong>
              </div>
            ))}
          </div>
        )}

        {children}

        <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end', marginTop: '1.25rem', flexWrap: 'wrap' }}>
          <button ref={cancelRef} type="button" className="ys-btn" disabled={loading} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`ys-btn ${variant === 'danger' ? 'ys-btn-danger' : 'ys-btn-primary'}`}
            disabled={loading}
            onClick={onConfirm}
          >
            {loading ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
