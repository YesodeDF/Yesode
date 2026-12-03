import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, Calendar, ExternalLink, LayoutDashboard, LogOut } from 'lucide-react';
import { useAuth } from '@shared/context/AuthContext';

interface AdminLayoutProps {
  children: React.ReactNode;
  basePath?: '' | '/admin';
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children, basePath = '/admin' }) => {
  const { t } = useTranslation();
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const monitoringPath = `${basePath}/monitoring`;
  const meetingsPath = `${basePath}/meetings`;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const linkStyle = ({ isActive }: { isActive: boolean }): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.7rem 0.9rem',
    borderRadius: '8px',
    textDecoration: 'none',
    fontSize: '0.9rem',
    fontWeight: 500,
    color: isActive ? '#f8fafc' : '#94a3b8',
    background: isActive ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
    border: isActive ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid transparent',
    transition: 'all 0.15s ease',
  });

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#070b14', color: '#f8fafc' }}>
      <aside
        style={{
          width: '250px',
          flexShrink: 0,
          background: '#0b1120',
          borderRight: '1px solid #1e293b',
          padding: '1.5rem 1rem',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ padding: '0 0.5rem 1.5rem', borderBottom: '1px solid #1e293b', marginBottom: '1.25rem' }}>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, letterSpacing: '0.04em', color: '#f8fafc' }}>
              YESODE
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.25rem' }}>
              {t('admin.portalSubtitle')}
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {basePath === '/admin' && (
              <NavLink to="/admin" end style={linkStyle}>
                <LayoutDashboard size={17} />
                <span>{t('admin.nav.overview')}</span>
              </NavLink>
            )}
            <NavLink to={monitoringPath} style={linkStyle}>
              <Activity size={17} />
              <span>{t('admin.nav.observatory')}</span>
            </NavLink>
            <NavLink to={meetingsPath} style={linkStyle}>
              <Calendar size={17} />
              <span>{t('admin.nav.meetings')}</span>
            </NavLink>
            {basePath === '' ? (
              <a href="https://yesode.com" style={linkStyle({ isActive: false })}>
                <ExternalLink size={17} />
                <span>{t('admin.nav.publicSite')}</span>
              </a>
            ) : (
              <NavLink to="/" style={linkStyle}>
                <ExternalLink size={17} />
                <span>{t('admin.nav.publicSite')}</span>
              </NavLink>
            )}
          </nav>
        </div>

        <div style={{ borderTop: '1px solid #1e293b', paddingTop: '1rem' }}>
          {currentUser?.email && (
            <div
              style={{
                fontSize: '0.75rem',
                color: '#94a3b8',
                marginBottom: '0.75rem',
                padding: '0 0.5rem',
                wordBreak: 'break-all',
              }}
            >
              {currentUser.email}
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              padding: '0.65rem 0.9rem',
              borderRadius: '8px',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#fca5a5',
              fontSize: '0.85rem',
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            <LogOut size={16} />
            <span>{t('admin.nav.logout')}</span>
          </button>
        </div>
      </aside>

      <main style={{ flex: 1, minWidth: 0, padding: '2rem', overflowY: 'auto' }}>
        {children}
      </main>
    </div>
  );
};
