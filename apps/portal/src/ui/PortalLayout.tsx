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
    <div className="min-h-screen bg-[#FBF5F3] text-[#000022] flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-[#E2D6D0] p-5 flex flex-col justify-between">
        <div>
          <div className="flex flex-col gap-2 mb-6 pb-4 border-b border-[#F0E7E3]">
            <img
              src="/brand/yesode-logo-horizontal.png"
              alt="Yesode"
              className="h-9 w-auto self-start object-contain"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#000022]">Portal do Cliente</span>
              <span className="text-xs text-[#4A4E69] truncate max-w-[130px]">{user.companyName}</span>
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
                        ? 'bg-[#E28413] text-white shadow-sm'
                        : 'text-[#4A4E69] hover:bg-[#F0E7E3] hover:text-[#000022]'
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

        <div className="hidden md:block pt-4 border-t border-[#E2D6D0]">
          <div className="text-xs font-medium text-[#000022] truncate">{user.fullName || user.email}</div>
          <div className="text-[11px] text-[#4A4E69] uppercase tracking-wider mt-0.5">{user.role}</div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-[#E2D6D0] bg-[#FBF5F3] text-xs font-medium text-[#000022] hover:bg-[#F0E7E3] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sair do Portal
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 md:p-8 max-w-6xl w-full mx-auto">
        {user.isAdminPreview && (
          <div className="mb-6 rounded-xl bg-[#000022] border border-[#E28413]/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-[#FBF5F3] text-xs sm:text-sm">
              <img
                src="/brand/yesode-mark-amber.png"
                alt="Yesode Admin"
                className="w-6 h-6 rounded-md shrink-0"
              />
              <Eye className="w-4 h-4 text-[#E28413] shrink-0" />
              <span>
                <strong>Modo Administrador</strong> · Visualizando visão do cliente:{' '}
                <span className="text-[#E28413] font-semibold">{user.companyName}</span>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {user.availableCompanies && user.availableCompanies.length > 0 && (
                <select
                  aria-label="Alternar cliente no Modo Administrador"
                  value={user.companyId}
                  disabled={switching}
                  onChange={handleCompanyChange}
                  className="bg-[#0b1120] border border-[#E28413]/50 rounded-lg px-2.5 py-1.5 text-xs text-[#FBF5F3] focus:outline-none focus:border-[#E28413]"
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
                className="px-3 py-1.5 rounded-lg bg-[#E28413] hover:bg-[#C9730F] text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                Sair do Preview
              </button>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between md:hidden mb-4 pb-3 border-b border-[#E2D6D0]">
          <div className="text-xs text-[#4A4E69] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#E28413]" />
            <span>{user.email}</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs text-[#000022] border border-[#E2D6D0] bg-white px-2.5 py-1 rounded"
          >
            Sair
          </button>
        </div>
        <Outlet key={user.companyId} />
      </main>
    </div>
  );
};
