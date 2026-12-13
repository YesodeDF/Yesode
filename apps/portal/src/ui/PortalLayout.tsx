import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Eye,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Newspaper,
  Star,
  UserCircle,
  Wallet,
} from 'lucide-react';
import { BrandLogo, ThemeToggle } from '@yesode/shared/ui';

export interface PortalCompanyOption {
  id: number;
  name: string;
}

export interface PortalUserSummary {
  userId: number;
  email: string;
  fullName: string;
  companyId: number;
  companyName: string;
  role: 'client_owner' | 'client_member' | 'client_viewer';
  isAdminPreview?: boolean;
  availableCompanies?: PortalCompanyOption[];
  searchIntelligenceEnabled?: boolean;
}

interface PortalLayoutProps {
  user: PortalUserSummary;
  onLogout: () => Promise<void>;
  onSwitchCompany?: (companyId: number) => Promise<void>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Visão Geral', icon: LayoutDashboard, end: true },
  { to: '/search-intelligence', label: 'Search Intelligence', icon: LayoutDashboard },
  { to: '/projects', label: 'Projetos & Entregas', icon: FolderKanban },
  { to: '/requests', label: 'Chamados', icon: MessageSquare },
  { to: '/news', label: 'Notícias', icon: Newspaper },
  { to: '/feedback', label: 'Avaliações & Feedback', icon: Star },
  { to: '/finance', label: 'Pagamentos', icon: Wallet },
  { to: '/meetings', label: 'Reuniões', icon: Calendar },
  { to: '/profile', label: 'Perfil', icon: UserCircle },
];

export const PortalLayout: React.FC<PortalLayoutProps> = ({ user, onLogout, onSwitchCompany }) => {
  const navigate = useNavigate();
  const [switching, setSwitching] = useState(false);

  const handleLogout = async () => {
    await onLogout();
    navigate('/login');
  };

  const handleCompanyChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const targetId = Number(e.target.value);
    if (!targetId || !onSwitchCompany || targetId === user.companyId) return;
    setSwitching(true);
    try {
      await onSwitchCompany(targetId);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-canvas text-brand-ink flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-brand-surface border-b md:border-b-0 md:border-r border-brand-border p-5 flex flex-col justify-between">
        <div>
          <div className="flex flex-col gap-2 mb-6 pb-4 border-b border-brand-sand">
            <BrandLogo variant="wordmark" height={34} alt="Yesode" />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-brand-ink">Portal do Cliente</span>
              <span className="text-xs text-brand-muted truncate max-w-[130px]">{user.companyName}</span>
            </div>
          </div>

          <nav aria-label="Navegação do Portal" className="flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
            {NAV_ITEMS.filter((item) => item.to !== '/search-intelligence' || user.searchIntelligenceEnabled === true).map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-brand-accent text-brand-on-accent shadow-sm'
                        : 'text-brand-muted hover:bg-brand-sand hover:text-brand-ink'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="hidden md:block pt-4 border-t border-brand-border">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-brand-ink truncate">{user.fullName || user.email}</div>
              <div className="text-[11px] text-brand-muted uppercase tracking-wider mt-0.5">{user.role}</div>
            </div>
            <ThemeToggle />
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-brand-border bg-brand-canvas text-xs font-medium text-brand-ink hover:bg-brand-sand transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Portal
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-8 max-w-6xl w-full mx-auto">
        {user.isAdminPreview && (
          <div className="mb-6 rounded-xl bg-brand-surface border-2 border-brand-accent px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-brand-ink text-xs sm:text-sm">
              <BrandLogo variant="mark" height={24} alt="Yesode Admin" />
              <Eye className="w-4 h-4 text-brand-accent-text shrink-0" />
              <span>
                <strong>Modo Administrador</strong> · Visualizando visão do cliente:{' '}
                <span className="text-brand-accent-text font-semibold">{user.companyName}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {user.availableCompanies && user.availableCompanies.length > 0 && (
                <select
                  aria-label="Alternar cliente no Modo Administrador"
                  value={user.companyId}
                  disabled={switching}
                  onChange={handleCompanyChange}
                  className="bg-brand-canvas border border-brand-border-strong rounded-lg px-2.5 py-1.5 text-xs text-brand-ink focus:outline-none focus:border-brand-accent"
                >
                  {user.availableCompanies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-brand-accent hover:bg-brand-accent-hover text-xs font-semibold text-brand-on-accent whitespace-nowrap transition-colors"
              >
                Sair do Preview
              </button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between md:hidden mb-4 pb-3 border-b border-brand-border">
          <div className="text-xs text-brand-muted flex items-center gap-2 min-w-0">
            <BrandLogo variant="mark" height={22} alt="Yesode" />
            <span className="truncate">{user.companyName}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-brand-ink border border-brand-border bg-brand-surface px-2.5 py-1.5 rounded min-h-[38px]"
            >
              Sair
            </button>
          </div>
        </div>
        <Outlet key={user.companyId} />
      </main>
    </div>
  );
};
