import React from 'react';
import { NavLink } from 'react-router-dom';
import { Briefcase, Building2, DollarSign, LayoutDashboard, MoreHorizontal } from 'lucide-react';

interface MobileBottomNavigationProps {
  basePath: '' | '/admin';
  moreActive: boolean;
  onOpenMore: () => void;
}

export const MobileBottomNavigation: React.FC<MobileBottomNavigationProps> = ({
  basePath,
  moreActive,
  onOpenMore,
}) => {
  const homeTo = basePath === '' ? '/' : '/admin';

  if (basePath === '/admin') {
    return (
      <nav className="ys-mobile-bottom-nav" aria-label="Navegação principal mobile">
        <NavLink to={homeTo} end className="ys-mobile-bottom-item">
          {({ isActive }) => (
            <span data-active={isActive} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
              <LayoutDashboard size={19} />
              <span>Início</span>
            </span>
          )}
        </NavLink>
        <button type="button" onClick={onOpenMore} data-active={moreActive} className="ys-mobile-bottom-item" style={{ gridColumn: 'span 4' }}>
          <MoreHorizontal size={19} />
          <span>Mais</span>
        </button>
      </nav>
    );
  }

  return (
    <nav className="ys-mobile-bottom-nav" aria-label="Navegação principal mobile">
      <NavLink to="/" end className="ys-mobile-bottom-item">
        {({ isActive }) => (
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
            <LayoutDashboard size={19} />
            <span>Início</span>
          </span>
        )}
      </NavLink>
      <NavLink to="/clients" className="ys-mobile-bottom-item">
        {({ isActive }) => (
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
            <Building2 size={19} />
            <span>Clientes</span>
          </span>
        )}
      </NavLink>
      <NavLink to="/projects" className="ys-mobile-bottom-item">
        {({ isActive }) => (
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
            <Briefcase size={19} />
            <span>Projetos</span>
          </span>
        )}
      </NavLink>
      <NavLink to="/finance" className="ys-mobile-bottom-item">
        {({ isActive }) => (
          <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', color: isActive ? 'var(--accent-primary)' : 'inherit' }}>
            <DollarSign size={19} />
            <span>Financeiro</span>
          </span>
        )}
      </NavLink>
      <button
        type="button"
        onClick={onOpenMore}
        data-active={moreActive}
        className="ys-mobile-bottom-item"
      >
        <MoreHorizontal size={19} />
        <span>Mais</span>
      </button>
    </nav>
  );
};
