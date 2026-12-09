import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Calendar,
  Eye,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Newspaper,
  Star,
  UserCircle,
  Wallet,
} from 'lucide-react';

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
}

interface PortalLayoutProps {
  user: PortalUserSummary;
  onLogout: () => Promise<void>;
  onSwitchCompany?: (companyId: number) => Promise<void>;
}

const NAV_ITEMS = [
  { to: '/', label: 'Visão Geral', icon: LayoutDashboard, end: true },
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
    <div className="min-h-screen bg-[#070B14] text-slate-100 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-[#0B1120] border-b md:border-b-0 md:border-r border-slate-800/80 p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300 font-bold">
              Y
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Yesode Portal</div>
              <div className="text-xs text-slate-400 truncate max-w-[160px]">{user.companyName}</div>
            </div>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-amber-400/15 text-amber-200 border border-amber-400/30'
                        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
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

        <div className="hidden md:block pt-4 border-t border-slate-800/80">
          <div className="text-xs text-slate-400 truncate">{user.fullName || user.email}</div>
          <div className="text-[11px] text-slate-500 uppercase tracking-wider mt-0.5">{user.role}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-700/80 text-xs text-slate-300 hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Portal
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8 max-w-6xl w-full mx-auto">
        {user.isAdminPreview && (
          <div className="mb-6 rounded-xl bg-amber-500/10 border border-amber-400/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2.5 text-amber-200 text-xs sm:text-sm">
              <Eye className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                <strong>Modo Administrador</strong> · Visualizando visão do cliente:{' '}
                <span className="text-white font-semibold">{user.companyName}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {user.availableCompanies && user.availableCompanies.length > 0 && (
                <select
                  aria-label="Alternar cliente no Modo Administrador"
                  value={user.companyId}
                  disabled={switching}
                  onChange={handleCompanyChange}
                  className="bg-[#070B14] border border-amber-400/40 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-300"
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
                className="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-xs font-medium text-amber-100 whitespace-nowrap transition-colors"
              >
                Sair do Preview
              </button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between md:hidden mb-4 pb-3 border-b border-slate-800">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-amber-300" />
            <span>{user.email}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs text-slate-300 border border-slate-700 px-2.5 py-1 rounded"
          >
            Sair
          </button>
        </div>
        <Outlet key={user.companyId} />
      </main>
    </div>
  );
};
