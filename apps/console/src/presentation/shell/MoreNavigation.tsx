import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  Building2,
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
import { useActiveClientTabs } from '@/clients/ActiveClientContext';
import { useConsoleLang, type ConsoleLang } from '@/i18n/consoleLocale';
import { ThemeToggle } from '@yesode/shared/ui';

interface MoreNavigationProps {
  open: boolean;
  basePath: '' | '/admin';
  userEmail?: string;
  totpEnabled?: boolean;
  onClose: () => void;
  onOpenSecurity: () => void;
  onLogout: () => void;
}

export const MoreNavigation: React.FC<MoreNavigationProps> = ({
  open,
  basePath,
  userEmail,
  totpEnabled,
  onClose,
  onOpenSecurity,
  onLogout,
}) => {
  const { lang, setLang } = useConsoleLang();
  const { openClients } = useActiveClientTabs();
  if (!open) return null;

  const itemStyle = ({ isActive }: { isActive: boolean }): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.8rem 0.9rem',
    borderRadius: '10px',
    textDecoration: 'none',
    fontSize: '0.92rem',
    fontWeight: 600,
    minHeight: '44px',
    color: isActive ? 'var(--accent-on-primary)' : 'var(--text-primary)',
    background: isActive ? 'var(--accent-primary)' : 'var(--bg-canvas)',
    border: isActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
  });

  return (
    <div
      className="ys-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Navegação completa do Console"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ys-modal-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>Menu do Console</div>
            {userEmail && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{userEmail}</div>}
          </div>
          <button type="button" aria-label="Fechar menu" onClick={onClose} className="ys-btn" style={{ minWidth: '44px', padding: '0.4rem' }}>
            <X size={18} />
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <NavLink to={basePath === '' ? '/' : '/admin'} end style={itemStyle} onClick={onClose}>
            <LayoutDashboard size={18} />
            <span>Overview</span>
          </NavLink>
          {basePath === '' && (
            <>
              <NavLink to="/clients" end style={itemStyle} onClick={onClose}>
                <Building2 size={18} />
                <span>Clientes</span>
              </NavLink>
              {openClients.map((client) => (
                <NavLink key={client.id} to={`/clients/${client.id}`} style={itemStyle} onClick={onClose}>
                  <CornerDownRight size={16} />
                  <span>{client.name}</span>
                </NavLink>
              ))}
              <NavLink to="/crm" style={itemStyle} onClick={onClose}>
                <Users size={18} />
                <span>Comercial & Reuniões</span>
              </NavLink>
              <NavLink to="/projects" style={itemStyle} onClick={onClose}>
                <Briefcase size={18} />
                <span>Projetos</span>
              </NavLink>
              <NavLink to="/finance" style={itemStyle} onClick={onClose}>
                <DollarSign size={18} />
                <span>Financeiro</span>
              </NavLink>
            </>
          )}
          <NavLink to={`${basePath}/monitoring`} style={itemStyle} onClick={onClose}>
            <Activity size={18} />
            <span>Observatory</span>
          </NavLink>
          {basePath === '' && (
            <>
              <NavLink to="/seo" style={itemStyle} onClick={onClose}>
                <SearchCheck size={18} />
                <span>Search & GEO</span>
              </NavLink>
              <NavLink to="/settings" style={itemStyle} onClick={onClose}>
                <Settings size={18} />
                <span>Configurações</span>
              </NavLink>
            </>
          )}
          <a
            href="https://yesode.com"
            style={itemStyle({ isActive: false })}
            onClick={onClose}
          >
            <ExternalLink size={18} />
            <span>Site Público</span>
          </a>
        </nav>

        <div style={{ borderTop: '1px solid var(--border-subtle)', marginTop: '1rem', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.45rem 0.75rem', borderRadius: '10px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>
              Aparência (Claro / Escuro)
            </span>
            <ThemeToggle />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0.75rem', borderRadius: '10px', background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <Globe size={15} />
              Idioma
            </span>
            <div style={{ display: 'flex', gap: '0.3rem' }}>
              {(['pt', 'en', 'es'] as ConsoleLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  style={{
                    padding: '0.3rem 0.6rem',
                    borderRadius: '6px',
                    border: lang === code ? '1px solid var(--accent-primary-border)' : '1px solid transparent',
                    background: lang === code ? 'var(--accent-primary-bg)' : 'transparent',
                    color: lang === code ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                  }}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="ys-btn ys-btn-primary"
            onClick={() => {
              onClose();
              onOpenSecurity();
            }}
          >
            <ShieldCheck size={17} />
            <span>{totpEnabled ? 'Segurança · 2FA Ativo' : 'Configurar Segurança / 2FA'}</span>
          </button>
          <button type="button" className="ys-btn ys-btn-danger" onClick={onLogout}>
            <LogOut size={17} />
            <span>Sair do Console</span>
          </button>
        </div>
      </div>
    </div>
  );
};
