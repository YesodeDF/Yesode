import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, actions }) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      flexWrap: 'wrap',
      gap: '0.9rem',
      marginBottom: '1.25rem',
    }}
  >
    <div style={{ minWidth: 0 }}>
      <h1 style={{ fontSize: '1.45rem', fontWeight: 700, margin: '0 0 0.25rem 0', lineHeight: 1.2 }}>
        {title}
      </h1>
      {subtitle && (
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem', lineHeight: 1.45 }}>
          {subtitle}
        </p>
      )}
    </div>
    {actions && (
      <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {actions}
      </div>
    )}
  </div>
);
