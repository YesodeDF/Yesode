import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useLocation, Link, useParams } from 'react-router-dom';
import { getStrategicPath, getToolPath, normalizeLang, type ToolTab } from '@modules/marketing/domain/SiteRoutes.ts';
import { Button } from 'primereact/button';
import { useTranslation } from 'react-i18next';
import { ThemeToggle } from '../ThemeToggle/ThemeToggle';
import { LanguageSwitcher } from '../LanguageSwitcher/LanguageSwitcher';
import { scrollToSection } from '@shared/utils/scrollToSection';
import { trackEvent } from '@shared/utils/analytics';
import { ChevronDown, Wrench, QrCode, Video, Smile } from 'lucide-react';
import './Header.scss';

export interface HeaderShellProps {
  labsBaseUrl?: string;
  logoTo?: string;
  logoTitle?: string;
  onLogoClick?: (e: React.MouseEvent) => void;
  desktopAdminSlot?: React.ReactNode;
  mobileAdminSlot?: (closeMobile: () => void) => React.ReactNode;
}

export const HeaderShell: React.FC<HeaderShellProps> = ({
  labsBaseUrl,
  logoTo,
  logoTitle = 'Yesode',
  onLogoClick,
  desktopAdminSlot,
  mobileAdminSlot,
}) => {
  const { t } = useTranslation();
  const { lang = 'pt' } = useParams<{ lang: string }>();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsDropdownOpen, setToolsDropdownOpen] = useState(false);
  const dropdownCloseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const handleToolsMouseEnter = () => {
    if (dropdownCloseTimeoutRef.current) {
      clearTimeout(dropdownCloseTimeoutRef.current);
      dropdownCloseTimeoutRef.current = null;
    }
    setToolsDropdownOpen(true);
  };

  const handleToolsMouseLeave = () => {
    if (dropdownCloseTimeoutRef.current) {
      clearTimeout(dropdownCloseTimeoutRef.current);
    }
    dropdownCloseTimeoutRef.current = setTimeout(() => {
      setToolsDropdownOpen(false);
    }, 450);
  };

  const handleToolsClick = () => {
    setToolsDropdownOpen((prev) => !prev);
  };

  const normalizedLang = normalizeLang(lang);
  const isHome = location.pathname === `/${lang}` || location.pathname === `/${lang}/`;

  const routeLinks = [
    { to: getStrategicPath(normalizedLang, 'enterprise'), label: t('header.nav_enterprise') },
    { to: getStrategicPath(normalizedLang, 'business'), label: t('header.nav_business') },
    { to: getStrategicPath(normalizedLang, 'cases'), label: t('header.nav_cases') },
  ];

  const navLinks = [
    { id: 'products', label: t('header.nav_products') },
    { id: 'pillars', label: t('header.nav_capabilities') },
    { id: 'faq', label: t('header.nav_faq') },
    { id: 'contact', label: t('header.nav_contact') },
  ];

  const buildToolHref = (tab?: ToolTab): { external: boolean; href: string } => {
    if (labsBaseUrl) {
      const cleanBase = labsBaseUrl.replace(/\/+$/, '');
      const path = tab ? `/${normalizedLang}/${tab}` : `/${normalizedLang}`;
      return { external: true, href: `${cleanBase}${path}` };
    }
    return { external: false, href: getToolPath(normalizedLang, tab) };
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNav = (id: string) => {
    setMobileOpen(false);
    trackEvent('nav_link_click', { target: id });
    if (!isHome) {
      navigate(`/${normalizedLang}#` + id);
    } else {
      scrollToSection(id);
    }
  };

  const handleHeaderCta = () => {
    trackEvent('cta_header_click');
    setMobileOpen(false);
    if (!isHome) {
      navigate(`/${normalizedLang}#contact`);
    } else {
      scrollToSection('contact');
    }
  };

  const renderToolLink = (
    tab: ToolTab | undefined,
    className: string,
    onClick: () => void,
    children: React.ReactNode
  ) => {
    const target = buildToolHref(tab);
    if (target.external) {
      return (
        <a href={target.href} className={className} onClick={onClick}>
          {children}
        </a>
      );
    }
    return (
      <Link to={target.href} className={className} onClick={onClick}>
        {children}
      </Link>
    );
  };

  return (
    <header className={`ys-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="ys-header-shell">
        <Link
          className="ys-logo"
          to={logoTo || `/${normalizedLang}`}
          onClick={onLogoClick}
          aria-label="Yesode"
          title={logoTitle}
        >
          <svg className="ys-logo-mark" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="ys-logo-grad" x1="0" y1="0" x2="28" y2="28">
                <stop offset="0%" stopColor="#E0C277" />
                <stop offset="100%" stopColor="#C4A962" />
              </linearGradient>
            </defs>
            <path d="M4 6 L14 14 L24 6 L24 10 L14 18 L4 10 Z" fill="url(#ys-logo-grad)" />
            <rect x="12" y="16" width="4" height="8" rx="1" fill="url(#ys-logo-grad)" />
          </svg>
          <span className="ys-logo-text">Yesode</span>
          <span className="ys-logo-dot">.</span>
        </Link>

        <nav className="ys-nav" aria-label={t('header.nav_aria')}>
          {routeLinks.map((item) => (
            <Link key={item.to} to={item.to} className="ys-nav-link">
              {item.label}
            </Link>
          ))}
          {navLinks.map((link) => (
            <button
              key={link.id}
              type="button"
              className="ys-nav-link"
              onClick={() => handleNav(link.id)}
            >
              {link.label}
            </button>
          ))}

          <div
            className="ys-tools-nav-menu"
            onMouseEnter={handleToolsMouseEnter}
            onMouseLeave={handleToolsMouseLeave}
          >
            <button
              type="button"
              className="ys-nav-link ys-tools-trigger"
              onClick={handleToolsClick}
            >
              <Wrench size={14} />
              <span>{t('header.tools')}</span>
              <ChevronDown size={13} className={`ys-chevron ${toolsDropdownOpen ? 'is-open' : ''}`} />
            </button>

            {toolsDropdownOpen && (
              <div
                className="ys-tools-dropdown"
                onMouseEnter={handleToolsMouseEnter}
                onMouseLeave={handleToolsMouseLeave}
              >
                {renderToolLink(
                  'qr',
                  'ys-tools-dropdown-item',
                  () => setToolsDropdownOpen(false),
                  <>
                    <QrCode size={15} />
                    <div>
                      <strong>{t('header.tools_qr_title')}</strong>
                      <small>{t('header.tools_qr_sub')}</small>
                    </div>
                  </>
                )}
                {renderToolLink(
                  'media',
                  'ys-tools-dropdown-item',
                  () => setToolsDropdownOpen(false),
                  <>
                    <Video size={15} />
                    <div>
                      <strong>{t('header.tools_media_title')}</strong>
                      <small>{t('header.tools_media_sub')}</small>
                    </div>
                  </>
                )}
                {renderToolLink(
                  'sticker',
                  'ys-tools-dropdown-item',
                  () => setToolsDropdownOpen(false),
                  <>
                    <Smile size={15} />
                    <div>
                      <strong>{t('header.tools_sticker_title')}</strong>
                      <small>{t('header.tools_sticker_sub')}</small>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {desktopAdminSlot}
        </nav>

        <div className="ys-operations">
          <LanguageSwitcher />
          <ThemeToggle />
          <Button
            label={t('header.cta')}
            className="p-button-primary ys-cta-btn"
            onClick={handleHeaderCta}
          />
          <button
            type="button"
            className={`ys-burger ${mobileOpen ? 'is-open' : ''}`}
            aria-label={t('header.toggle_theme')}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>

      <div className={`ys-mobile-panel ${mobileOpen ? 'is-open' : ''}`}>
        {routeLinks.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="ys-mobile-link"
            onClick={() => setMobileOpen(false)}
          >
            {item.label}
          </Link>
        ))}
        {navLinks.map((link) => (
          <button
            key={link.id}
            type="button"
            className="ys-mobile-link"
            onClick={() => handleNav(link.id)}
          >
            {link.label}
          </button>
        ))}

        <div className="ys-mobile-tools-section">
          {renderToolLink(
            undefined,
            'ys-mobile-link ys-mobile-tools-header',
            () => setMobileOpen(false),
            <>
              <Wrench size={16} /> <span>{t('header.tools_free')}</span>
            </>
          )}
          <div className="ys-mobile-tools-sublinks">
            {renderToolLink(
              'qr',
              'ys-mobile-sublink',
              () => setMobileOpen(false),
              <>
                <QrCode size={14} /> <span>{t('header.tools_qr_title')}</span>
              </>
            )}
            {renderToolLink(
              'media',
              'ys-mobile-sublink',
              () => setMobileOpen(false),
              <>
                <Video size={14} /> <span>{t('header.tools_media_title')}</span>
              </>
            )}
            {renderToolLink(
              'sticker',
              'ys-mobile-sublink',
              () => setMobileOpen(false),
              <>
                <Smile size={14} /> <span>{t('header.tools_sticker_title')}</span>
              </>
            )}
          </div>
        </div>

        <div className="ys-mobile-cta-row">
          <Button
            label={t('header.cta')}
            className="p-button-primary ys-mobile-cta-btn"
            onClick={handleHeaderCta}
          />
        </div>

        {mobileAdminSlot ? mobileAdminSlot(() => setMobileOpen(false)) : null}
      </div>
    </header>
  );
};
