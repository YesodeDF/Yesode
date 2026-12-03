import React from 'react';
import { useNavigate, Link, useParams } from 'react-router-dom';
import { useAuth } from '@shared/context/AuthContext';
import { Mail, Activity, LayoutDashboard } from 'lucide-react';
import { HeaderShell } from './HeaderShell';

export const Header: React.FC = () => {
  const { lang = 'pt' } = useParams<{ lang: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, openLoginModal } = useAuth();

  const handleLogoClick = (e: React.MouseEvent) => {
    if (isAuthenticated) {
      navigate('/admin');
    } else {
      e.preventDefault();
      openLoginModal();
    }
  };

  return (
    <HeaderShell
      logoTo={isAuthenticated ? '/admin' : `/${lang}`}
      logoTitle={isAuthenticated ? 'Ir para Painel Admin' : 'Yesode'}
      onLogoClick={handleLogoClick}
      desktopAdminSlot={
        isAuthenticated ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              marginLeft: '1rem',
              paddingLeft: '1rem',
              borderLeft: '1px solid rgba(196, 169, 98, 0.3)',
            }}
          >
            <Link
              to="/admin"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#C4A962',
                fontWeight: 600,
                fontSize: '0.85rem',
              }}
            >
              <LayoutDashboard size={15} /> Dashboard
            </Link>
            <Link
              to="/admin/monitoring"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#9CA3AF',
                fontSize: '0.85rem',
              }}
            >
              <Activity size={15} /> Observatory
            </Link>
            <Link
              to="/admin/meetings"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: '#9CA3AF',
                fontSize: '0.85rem',
              }}
            >
              <Mail size={15} /> Meetings
            </Link>
          </div>
        ) : null
      }
      mobileAdminSlot={(closeMobile) =>
        isAuthenticated ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              marginTop: '1rem',
              paddingTop: '1rem',
              borderTop: '1px solid rgba(196, 169, 98, 0.3)',
            }}
          >
            <Link
              to="/admin"
              onClick={closeMobile}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: '#C4A962',
                fontWeight: 600,
              }}
            >
              <LayoutDashboard size={18} /> Admin Dashboard
            </Link>
            <Link
              to="/admin/monitoring"
              onClick={closeMobile}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: '#E5E7EB',
              }}
            >
              <Activity size={18} /> Observatory
            </Link>
            <Link
              to="/admin/meetings"
              onClick={closeMobile}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: '#E5E7EB',
              }}
            >
              <Mail size={18} /> Meetings
            </Link>
          </div>
        ) : null
      }
    />
  );
};
