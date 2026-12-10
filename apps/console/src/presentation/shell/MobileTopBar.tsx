import React from 'react';
import { Menu, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@yesode/shared/ui';

interface MobileTopBarProps {
  title: string;
  totpEnabled?: boolean;
  onOpenMenu: () => void;
  onOpenSecurity: () => void;
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  title,
  totpEnabled,
  onOpenMenu,
  onOpenSecurity,
}) => (
  <header className="ys-mobile-topbar">
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
      <button
        type="button"
        aria-label="Abrir navegação"
        onClick={onOpenMenu}
        className="ys-btn"
        style={{ padding: '0.45rem 0.65rem', minHeight: '44px', minWidth: '44px' }}
      >
        <Menu size={18} />
      </button>
      <img
        src="/brand/yesode-mark-light.png"
        alt="Yesode"
        style={{ width: '28px', height: '28px', objectFit: 'contain', flexShrink: 0 }}
      />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: '0.68rem', letterSpacing: '0.06em', color: 'var(--text-muted)', fontWeight: 700 }}>
          YESODE CONSOLE
        </div>
        <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {title}
        </div>
      </div>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
      <ThemeToggle />
      <button
        type="button"
        aria-label="Segurança e 2FA"
        onClick={onOpenSecurity}
        className="ys-btn"
        style={{
          padding: '0.4rem 0.7rem',
          minHeight: '44px',
          fontSize: '0.75rem',
          borderColor: totpEnabled ? 'var(--brand-success-border)' : 'var(--border-strong)',
          color: totpEnabled ? 'var(--color-success)' : 'var(--accent-primary-text)',
        }}
      >
        <ShieldCheck size={16} />
        <span>{totpEnabled ? '2FA' : 'Ativar 2FA'}</span>
      </button>
    </div>
  </header>
);
