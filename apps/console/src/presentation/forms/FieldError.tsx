import React from 'react';

interface FieldErrorProps {
  message?: string | null;
}

export const FieldError: React.FC<FieldErrorProps> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      style={{
        fontSize: '0.75rem',
        color: 'var(--color-danger)',
        marginTop: '0.22rem',
        lineHeight: 1.35,
      }}
    >
      {message}
    </div>
  );
};
