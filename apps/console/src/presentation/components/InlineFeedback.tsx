import React from 'react';

export const InlineFeedback: React.FC<{
  message: string | null;
  tone?: 'info' | 'error' | 'success';
}> = ({ message, tone = 'info' }) => {
  if (!message) return null;
  const palette =
    tone === 'error'
      ? { bg: 'var(--color-danger-bg)', border: 'rgba(248,113,113,0.45)', color: '#fecaca' }
      : tone === 'success'
        ? { bg: 'var(--color-success-bg)', border: 'rgba(52,211,153,0.45)', color: '#a7f3d0' }
        : { bg: 'var(--accent-primary-bg)', border: 'var(--accent-primary-border)', color: '#e0f2fe' };

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        marginBottom: '1rem',
        padding: '0.75rem 1rem',
        borderRadius: 'var(--radius-md)',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.color,
        fontSize: '0.88rem',
      }}
    >
      {message}
    </div>
  );
};
