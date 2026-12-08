import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  SearchCheck,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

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
    color: isActive ? '#f8fafc' : '#cbd5e1',
    background: isActive ? 'var(--accent-primary-bg)' : 'var(--bg-canvas)',
    border: isActive ? '1px solid var(--accent-primary-border)' : '1px solid var(--border-subtle)',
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
              <NavLink to="/crm" style={itemStyle} onClick={onClose}>
                <Users size={18} />
                <span>CRM</span>
              </NavLink>
              <NavLink to="/clients" style={itemStyle} onClick={onClose}>
                <Building2 size={18} />
                <span>Clientes</span>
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
          <NavLink to={`${basePath}/meetings`} style={itemStyle} onClick={onClose}>
            <Calendar size={18} />
            <span>Reuniões</span>
          </NavLink>
          <NavLink to={`${basePath}/monitoring`} style={itemStyle} onClick={onClose}>
            <Activity size={18} />
            <span>Observatory</span>
          </NavLink>
          {basePath === '' && (
            <>
              <NavLink to="/seo" style={itemStyle} onClick={onClose}>
                <SearchCheck size={18} />
                <span>Search Intelligence</span>
              </NavLink>
              <NavLink to="/portal" style={itemStyle} onClick={onClose}>
                <ShieldCheck size={18} />
                <span>Portal do Cliente</span>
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
