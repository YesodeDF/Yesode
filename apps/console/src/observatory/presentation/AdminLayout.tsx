import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Activity, Briefcase, Building2, Calendar, DollarSign, ExternalLink, LayoutDashboard, LogOut, SearchCheck, Settings, ShieldCheck, Users } from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '@/auth/AuthContext';
import { adminFetch } from '@/auth/adminFetch';

interface AdminLayoutProps {
  children: React.ReactNode;
  basePath?: '' | '/admin';
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children, basePath = '/admin' }) => {
  const { t } = useTranslation();
  const { currentUser, logout, refreshSession } = useAuth();
  const navigate = useNavigate();
  const monitoringPath = `${basePath}/monitoring`;
  const meetingsPath = `${basePath}/meetings`;
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string; qrDataUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpFeedback, setTotpFeedback] = useState<string | null>(null);

  const handleSetup2fa = async () => {
    setTotpFeedback(null);
    const res = await adminFetch('/api/observatory/admin?action=setup-2fa', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.secret && data?.otpauthUri) {
      const qrDataUrl = await QRCode.toDataURL(String(data.otpauthUri), {
        width: 184,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setTotpSetup({
        secret: String(data.secret),
        otpauthUri: String(data.otpauthUri || ''),
        qrDataUrl,
      });
    } else {
      setTotpFeedback(data?.error || 'Erro ao iniciar 2FA.');
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpFeedback(null);
    const res = await adminFetch('/api/observatory/admin?action=verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ totpCode }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setTotpSetup(null);
      setTotpCode('');
      setTotpFeedback('2FA ativado.');
      await refreshSession();
    } else {
      setTotpFeedback(data?.error || 'Código 2FA inválido.');
    }
  };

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

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <NavLink to={basePath === '' ? '/' : '/admin'} end style={linkStyle}>
              <LayoutDashboard size={17} />
              <span>{t('admin.nav.overview')}</span>
            </NavLink>
            {basePath === '' && (
              <>
                <NavLink to="/crm" style={linkStyle}>
                  <Users size={17} />
                  <span>CRM</span>
                </NavLink>
                <NavLink to="/clients" style={linkStyle}>
                  <Building2 size={17} />
                  <span>Clientes</span>
                </NavLink>
                <NavLink to="/projects" style={linkStyle}>
                  <Briefcase size={17} />
                  <span>Projetos</span>
                </NavLink>
              </>
            )}
            <NavLink to={meetingsPath} style={linkStyle}>
              <Calendar size={17} />
              <span>{t('admin.nav.meetings')}</span>
            </NavLink>
            {basePath === '' && (
              <NavLink to="/finance" style={linkStyle}>
                <DollarSign size={17} />
                <span>Financeiro</span>
              </NavLink>
            )}
            <NavLink to={monitoringPath} style={linkStyle}>
              <Activity size={17} />
              <span>{t('admin.nav.observatory')}</span>
            </NavLink>
            {basePath === '' && (
              <NavLink to="/seo" style={linkStyle}>
                <SearchCheck size={17} />
                <span>Search Intelligence</span>
              </NavLink>
            )}
            {basePath === '' && (
              <NavLink to="/portal" style={linkStyle}>
                <ShieldCheck size={17} />
                <span>Portal do Cliente</span>
              </NavLink>
            )}
            {basePath === '' && (
              <NavLink to="/settings" style={linkStyle}>
                <Settings size={17} />
                <span>Configurações</span>
              </NavLink>
            )}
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
                marginBottom: '0.5rem',
                padding: '0 0.5rem',
                wordBreak: 'break-all',
              }}
            >
              {currentUser.email}
            </div>
          )}
          <div style={{ marginBottom: '0.75rem' }}>
            {currentUser?.totpEnabled ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.75rem',
                  color: '#34d399',
                  padding: '0.35rem 0.5rem',
                }}
              >
                <ShieldCheck size={14} />
                <span>2FA Ativo</span>
              </div>
            ) : !totpSetup ? (
              <button
                type="button"
                onClick={handleSetup2fa}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  background: 'rgba(56, 189, 248, 0.08)',
                  color: '#38bdf8',
                  fontSize: '0.78rem',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <ShieldCheck size={14} />
                <span>Ativar 2FA (TOTP)</span>
              </button>
            ) : (
              <form
                onSubmit={handleVerify2fa}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                  padding: '0.6rem',
                  borderRadius: '8px',
                  background: '#0b1120',
                  border: '1px solid #334155',
                }}
              >
                <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                  Escaneie no Authenticator (Google / 1Password / Authy):
                </div>
                <img
                  src={totpSetup.qrDataUrl}
                  alt="QR Code 2FA"
                  style={{
                    width: '168px',
                    height: '168px',
                    borderRadius: '8px',
                    background: '#ffffff',
                    padding: '4px',
                    alignSelf: 'center',
                  }}
                />
                <details>
                  <summary style={{ fontSize: '0.7rem', color: '#94a3b8', cursor: 'pointer' }}>
                    Ou digite a chave manualmente
                  </summary>
                  <code style={{ fontSize: '0.7rem', color: '#38bdf8', wordBreak: 'break-all' }}>
                    {totpSetup.secret}
                  </code>
                </details>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Código 6 dígitos"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  style={{
                    padding: '0.4rem 0.5rem',
                    borderRadius: '6px',
                    border: '1px solid #334155',
                    background: '#0f172a',
                    color: '#f8fafc',
                    fontSize: '0.8rem',
                  }}
                />
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <button
                    type="submit"
                    style={{
                      flex: 1,
                      padding: '0.4rem',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#0284c7',
                      color: '#fff',
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Confirmar 2FA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTotpSetup(null);
                      setTotpCode('');
                    }}
                    style={{
                      padding: '0.4rem 0.6rem',
                      borderRadius: '6px',
                      border: '1px solid #334155',
                      background: 'transparent',
                      color: '#94a3b8',
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
            {totpFeedback && (
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', marginTop: '0.35rem', padding: '0 0.5rem' }}>
                {totpFeedback}
              </div>
            )}
          </div>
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
