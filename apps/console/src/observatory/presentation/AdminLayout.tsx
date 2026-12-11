import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronRight,
  Copy,
  CornerDownRight,
  DollarSign,
  ExternalLink,
  Globe,
  LayoutDashboard,
  LogOut,
  SearchCheck,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useAuth } from '@/auth/AuthContext';
import { adminFetch } from '@/auth/adminFetch';
import { useActiveClientTabs } from '@/clients/ActiveClientContext';
import { useConsoleLang, type ConsoleLang } from '@/i18n/consoleLocale';
import { MobileTopBar } from '@/presentation/shell/MobileTopBar';
import { MobileBottomNavigation } from '@/presentation/shell/MobileBottomNavigation';
import { MoreNavigation } from '@/presentation/shell/MoreNavigation';
import { ThemeToggle } from '@yesode/shared/ui';

interface AdminLayoutProps {
  children: React.ReactNode;
  basePath?: '' | '/admin';
}

function resolvePageTitle(pathname: string): string {
  if (pathname.startsWith('/crm')) return 'Comercial & Reuniões';
  if (/^\/clients\/\d+/.test(pathname)) return 'Workspace do Cliente';
  if (pathname.startsWith('/clients')) return 'Clientes';
  if (pathname.startsWith('/projects')) return 'Projetos';
  if (pathname.startsWith('/finance')) return 'Financeiro';
  if (pathname.includes('/meetings')) return 'Reuniões';
  if (pathname.includes('/monitoring')) return 'Observatory';
  if (pathname.startsWith('/seo')) return 'Search & GEO';
  if (pathname.startsWith('/settings')) return 'Configurações';
  return 'Overview';
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children, basePath = '/admin' }) => {
  const { t } = useTranslation();
  const { lang, setLang } = useConsoleLang();
  const { currentUser, logout, refreshSession } = useAuth();
  const { openClients, closeClient } = useActiveClientTabs();
  const navigate = useNavigate();
  const location = useLocation();
  const monitoringPath = `${basePath}/monitoring`;

  const isEngineeringRoute = ['/monitoring', '/seo', '/settings'].some((p) =>
    location.pathname.includes(p),
  );
  const [engOpen, setEngOpen] = useState(isEngineeringRoute);

  const [moreOpen, setMoreOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string; qrDataUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpFeedback, setTotpFeedback] = useState<string | null>(null);

  const handleSetup2fa = async () => {
    setTotpFeedback(null);
    setSecurityModalOpen(true);
    const res = await adminFetch('/api/observatory/admin?action=setup-2fa', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.secret && data?.otpauthUri) {
      const qrDataUrl = await QRCode.toDataURL(String(data.otpauthUri), {
        width: 184,
        margin: 2,
        color: { dark: 'var(--bg-surface)', light: '#ffffff' },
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
      setTotpFeedback('2FA ativado com sucesso.');
      await refreshSession();
    } else {
      setTotpFeedback(data?.error || 'Código 2FA inválido.');
    }
  };

  const handleCopySecret = async () => {
    if (!totpSetup?.secret) return;
    await navigator.clipboard?.writeText(totpSetup.secret).catch(() => {});
    setTotpFeedback('Chave secreta copiada. Guarde em local seguro e nunca compartilhe.');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const linkStyle = ({ isActive }: { isActive: boolean }): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.68rem 0.9rem',
    borderRadius: '8px',
    textDecoration: 'none',
    fontSize: '0.9rem',
    fontWeight: isActive ? 600 : 500,
    color: isActive ? 'var(--accent-on-primary)' : 'var(--text-muted)',
    background: isActive ? 'var(--accent-primary)' : 'transparent',
    border: isActive ? '1px solid var(--accent-primary)' : '1px solid transparent',
    transition: 'all 0.15s ease',
  });

  const isMoreRouteActive = ['/crm', '/meetings', '/monitoring', '/seo', '/settings'].some(
    (prefix) => location.pathname.includes(prefix),
  );

  return (
    <div className="ys-console-shell">
      <MobileTopBar
        title={resolvePageTitle(location.pathname)}
        totpEnabled={currentUser?.totpEnabled}
        onOpenMenu={() => setMoreOpen(true)}
        onOpenSecurity={() => {
          if (currentUser?.totpEnabled) {
            setSecurityModalOpen(true);
          } else {
            void handleSetup2fa();
          }
        }}
      />

      <aside className="ys-desktop-sidebar" aria-label="Navegação lateral desktop" style={{ background: 'var(--bg-surface)', borderRight: '1px solid var(--border-subtle)' }}>
        <div>
          <div style={{ padding: '0 0.35rem 1rem', borderBottom: '1px solid var(--border-subtle)', marginBottom: '1rem' }}>
            <div className="ys-brand-logo-wrap" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
              <img
                src="/brand/yesode-mark-light.png"
                alt="Yesode"
                style={{ height: '32px', width: 'auto', objectFit: 'contain', display: 'block' }}
              />
              <span style={{ fontWeight: 800, fontSize: '1.25rem', letterSpacing: '-0.04em', color: 'var(--text-primary)' }}>
                yesode<span style={{ color: '#E28413' }}>.</span>
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.35rem', fontWeight: 500 }}>
              {t('admin.portalSubtitle')}
            </div>
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
            <NavLink to={basePath === '' ? '/' : '/admin'} end style={linkStyle}>
              <LayoutDashboard size={17} />
              <span>{t('admin.nav.overview')}</span>
            </NavLink>
            {basePath === '' && (
              <>
                <NavLink to="/clients" end style={linkStyle}>
                  <Building2 size={17} />
                  <span>Clientes</span>
                </NavLink>

                {openClients.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.2rem',
                      paddingLeft: '0.65rem',
                      marginBottom: '0.2rem',
                      borderLeft: '2px solid var(--accent-primary-border)',
                      marginLeft: '0.7rem',
                    }}
                  >
                    {openClients.map((client) => {
                      const targetPath = `/clients/${client.id}`;
                      const isCurrent = location.pathname === targetPath;
                      return (
                        <div
                          key={client.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            borderRadius: '7px',
                            background: isCurrent ? 'var(--accent-primary-bg)' : 'transparent',
                            border: isCurrent
                              ? '1px solid var(--accent-primary-border)'
                              : '1px solid transparent',
                          }}
                        >
                          <NavLink
                            to={targetPath}
                            style={{
                              flex: 1,
                              minWidth: 0,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              padding: '0.45rem 0.55rem',
                              textDecoration: 'none',
                              fontSize: '0.82rem',
                              fontWeight: isCurrent ? 600 : 500,
                              color: isCurrent ? 'var(--text-primary)' : 'var(--text-muted)',
                            }}
                          >
                            <CornerDownRight size={13} style={{ flexShrink: 0, color: 'var(--accent-primary)' }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {client.name}
                            </span>
                          </NavLink>
                          <button
                            type="button"
                            aria-label={`Fechar aba de ${client.name}`}
                            onClick={() => {
                              closeClient(client.id);
                              if (isCurrent) navigate('/clients');
                            }}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              color: 'var(--text-muted)',
                              cursor: 'pointer',
                              padding: '0.35rem 0.45rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <NavLink to="/crm" style={linkStyle}>
                  <Users size={17} />
                  <span>Comercial</span>
                </NavLink>
                <NavLink to="/projects" style={linkStyle}>
                  <Briefcase size={17} />
                  <span>Projetos</span>
                </NavLink>
                <NavLink to="/finance" style={linkStyle}>
                  <DollarSign size={17} />
                  <span>Financeiro</span>
                </NavLink>
              </>
            )}

            <div style={{ marginTop: '0.45rem', paddingTop: '0.45rem', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setEngOpen((prev) => !prev)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.45rem 0.65rem',
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  cursor: 'pointer',
                }}
              >
                <span>Engenharia & Sistema</span>
                {engOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              </button>

              {engOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.2rem' }}>
                  <NavLink to={monitoringPath} style={linkStyle}>
                    <Activity size={16} />
                    <span>{t('admin.nav.observatory')}</span>
                  </NavLink>
                  {basePath === '' && (
                    <>
                      <NavLink to="/seo" style={linkStyle}>
                        <SearchCheck size={16} />
                        <span>Search & GEO</span>
                      </NavLink>
                      <NavLink to="/settings" style={linkStyle}>
                        <Settings size={16} />
                        <span>Configurações</span>
                      </NavLink>
                    </>
                  )}
                </div>
              )}
            </div>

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

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
          {currentUser?.email && (
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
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
                  color: 'var(--color-success)',
                  padding: '0.35rem 0.5rem',
                }}
              >
                <ShieldCheck size={14} />
                <span>2FA Ativo</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleSetup2fa()}
                className="ys-btn ys-btn-primary"
                style={{ width: '100%', fontSize: '0.8rem' }}
              >
                <ShieldCheck size={15} />
                <span>Ativar 2FA (TOTP)</span>
              </button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', padding: '0.35rem 0.5rem', marginBottom: '0.5rem', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Aparência
            </span>
            <ThemeToggle />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', padding: '0.35rem 0.5rem', marginBottom: '0.6rem', background: 'var(--bg-elevated)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              <Globe size={13} />
              Idioma
            </span>
            <div style={{ display: 'flex', gap: '0.2rem' }} role="group" aria-label="Idioma do Console">
              {(['pt', 'en', 'es'] as ConsoleLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  style={{
                    padding: '0.2rem 0.45rem',
                    borderRadius: '5px',
                    border: lang === code ? '1px solid var(--accent-primary)' : '1px solid transparent',
                    background: lang === code ? 'var(--accent-primary)' : 'transparent',
                    color: lang === code ? 'var(--accent-on-primary)' : 'var(--text-muted)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textTransform: 'uppercase',
                  }}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="ys-btn ys-btn-danger"
            style={{ width: '100%', fontSize: '0.85rem' }}
          >
            <LogOut size={16} />
            <span>{t('admin.nav.logout')}</span>
          </button>
        </div>
      </aside>

      <main className="ys-console-main">{children}</main>

      <MobileBottomNavigation
        basePath={basePath}
        moreActive={isMoreRouteActive}
        onOpenMore={() => setMoreOpen(true)}
      />

      <MoreNavigation
        open={moreOpen}
        basePath={basePath}
        userEmail={currentUser?.email}
        totpEnabled={currentUser?.totpEnabled}
        onClose={() => setMoreOpen(false)}
        onOpenSecurity={() => {
          if (currentUser?.totpEnabled) {
            setSecurityModalOpen(true);
          } else {
            void handleSetup2fa();
          }
        }}
        onLogout={() => void handleLogout()}
      />

      {securityModalOpen && (
        <div
          className="ys-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Segurança e 2FA"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSecurityModalOpen(false);
          }}
        >
          <div className="ys-modal-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '1.05rem' }}>
                <ShieldCheck size={18} color="var(--accent-primary)" />
                <span>Segurança da Conta (2FA)</span>
              </div>
              <button
                type="button"
                aria-label="Fechar modal de segurança"
                onClick={() => setSecurityModalOpen(false)}
                className="ys-btn"
                style={{ padding: '0.4rem', minWidth: '44px' }}
              >
                <X size={18} />
              </button>
            </div>

            {currentUser?.totpEnabled ? (
              <p style={{ color: 'var(--color-success)', fontSize: '0.9rem', margin: 0 }}>
                Autenticação em dois fatores (TOTP) já está ativa para {currentUser.email}.
              </p>
            ) : totpSetup ? (
              <form onSubmit={(e) => void handleVerify2fa(e)} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  Escaneie o QR Code em outro dispositivo com seu Authenticator (Google, 1Password ou Authy) ou copie a chave manual se estiver configurando neste mesmo aparelho.
                </p>
                <img
                  src={totpSetup.qrDataUrl}
                  alt="QR Code 2FA"
                  style={{
                    width: '184px',
                    height: '184px',
                    borderRadius: '10px',
                    background: '#ffffff',
                    padding: '6px',
                    alignSelf: 'center',
                  }}
                />
                <div className="ys-card-elevated" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Chave manual (nunca compartilhe):</div>
                  <code style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', wordBreak: 'break-all' }}>{totpSetup.secret}</code>
                  <button type="button" onClick={() => void handleCopySecret()} className="ys-btn">
                    <Copy size={15} />
                    <span>Copiar chave secreta</span>
                  </button>
                </div>
                <div>
                  <label htmlFor="ys-totp-code" style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                    Código de 6 dígitos
                  </label>
                  <input
                    id="ys-totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className="ys-input"
                  />
                </div>
                <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="ys-btn"
                    onClick={() => {
                      setTotpSetup(null);
                      setTotpCode('');
                      setSecurityModalOpen(false);
                    }}
                  >
                    Cancelar
                  </button>
                  <button type="submit" className="ys-btn ys-btn-primary">
                    Confirmar 2FA
                  </button>
                </div>
              </form>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Carregando configuração 2FA...</p>
            )}

            {totpFeedback && (
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.75rem' }}>
                {totpFeedback}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
