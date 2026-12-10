import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, ArrowRight, Calendar, Globe } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';

export const AdminDashboardPage: React.FC = () => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();

  const cards = [
    {
      to: '/admin/monitoring',
      icon: Activity,
      title: t('admin.dashboard.observatoryTitle'),
      description: t('admin.dashboard.observatoryDesc'),
    },
    {
      to: '/admin/meetings',
      icon: Calendar,
      title: t('admin.dashboard.meetingsTitle'),
      description: t('admin.dashboard.meetingsDesc'),
    },
    {
      to: '/',
      icon: Globe,
      title: t('admin.dashboard.publicSiteTitle'),
      description: t('admin.dashboard.publicSiteDesc'),
    },
  ];

  return (
    <div style={{ maxWidth: '1000px' }}>
      <header style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: '0 0 0.5rem', color: 'var(--text-primary)' }}>
          {t('admin.dashboard.title')}
        </h1>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.95rem' }}>
          {t('admin.dashboard.welcome', { email: currentUser?.email ?? 'operator' })}
        </p>
      </header>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '1.5rem',
                borderRadius: '12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                textDecoration: 'none',
                color: 'var(--text-primary)',
                gap: '1rem',
              }}
            >
              <div>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    background: 'rgba(56, 189, 248, 0.12)',
                    color: 'var(--accent-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '1rem',
                  }}
                >
                  <Icon size={20} />
                </div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 0.5rem' }}>
                  {card.title}
                </h2>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {card.description}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: 'var(--accent-primary)' }}>
                <span>{t('admin.dashboard.openModule')}</span>
                <ArrowRight size={15} />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
};
