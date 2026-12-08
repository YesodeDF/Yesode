import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link, useParams } from 'react-router-dom';
import { getStrategicPath, normalizeLang } from '../../i18n/SiteRoutes.ts';
import { Button } from 'primereact/button';
import { useTranslation } from 'react-i18next';
import { ThemeToggle } from '../ThemeToggle/ThemeToggle';
import { LanguageSwitcher } from '../LanguageSwitcher/LanguageSwitcher';
import { scrollToSection } from '../../telemetry/scrollToSection.ts';
import { trackEvent } from '../../telemetry/analytics.ts';
import { ArrowUpRight, FlaskConical } from 'lucide-react';
import './Header.scss';

export interface HeaderShellProps {
  surface?: 'site' | 'labs';
  labsBaseUrl?: string;
  logoTo?: string;
  logoTitle?: string;
  onLogoClick?: (e: React.MouseEvent) => void;
  desktopAdminSlot?: React.ReactNode;
  mobileAdminSlot?: (closeMobile: () => void) => React.ReactNode;
}

export const HeaderShell: React.FC<HeaderShellProps> = ({
  surface = 'site',
  labsBaseUrl = 'https://labs.yesode.com',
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
  const navigate = useNavigate();
  const location = useLocation();

  const normalizedLang = normalizeLang(lang);
  const isHome = location.pathname === `/${lang}` || location.pathname === `/${lang}/`;
  const cleanLabsBase = labsBaseUrl.replace(/\/+$/, '');
  const labsHref = `${cleanLabsBase}/${normalizedLang}`;
  const siteHref = `https://yesode.com/${normalizedLang}`;

  const siteRouteLinks = [
    { to: getStrategicPath(normalizedLang, 'enterprise'), label: t('header.nav_enterprise') },
    { to: getStrategicPath(normalizedLang, 'business'), label: t('header.nav_business') },
    { to: getStrategicPath(normalizedLang, 'cases'), label: t('header.nav_cases') },
    { to: getStrategicPath(normalizedLang, 'about'), label: t('header.nav_about') },
  ];

  const labsRouteLinks = [
    { to: `/${normalizedLang}`, label: 'Hub' },
    { to: `/${normalizedLang}/pix`, label: 'Pix' },
    { to: `/${normalizedLang}/media`, label: 'Media' },
    { to: `/${normalizedLang}/sticker`, label: 'Sticker' },
    { to: `/${normalizedLang}/observatory`, label: 'Observatory' },
  ];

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
    if (surface === 'labs') {
      window.location.assign(`${siteHref}#contact`);
      return;
    }
    if (!isHome) {
      navigate(`/${normalizedLang}#contact`);
    } else {
      scrollToSection('contact');
    }
  };

  return (
    <header className={`ys-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="ys-header-shell">
        <Link
          className="ys-logo"
          to={logoTo || `/${normalizedLang}`}
          onClick={onLogoClick}
          aria-label={logoTitle}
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
          <span className="ys-logo-text">{surface === 'labs' ? 'Yesode Labs' : 'Yesode'}</span>
          <span className="ys-logo-dot">.</span>
        </Link>

        <nav className="ys-nav" aria-label={t('header.nav_aria')}>
          {surface === 'labs' ? (
            <>
              {labsRouteLinks.map((item) => (
                <Link key={item.to} to={item.to} className="ys-nav-link">
                  {item.label}
                </Link>
              ))}
              <a href={siteHref} className="ys-nav-link ys-nav-link--accent">
                <span>Site Yesode</span>
                <ArrowUpRight size={14} />
              </a>
            </>
          ) : (
            <>
              {siteRouteLinks.map((item) => (
                <Link key={item.to} to={item.to} className="ys-nav-link">
                  {item.label}
                </Link>
              ))}
              <button
                type="button"
                className="ys-nav-link"
                onClick={() => handleNav('pillars')}
              >
                {t('header.nav_capabilities')}
              </button>
              <a href={labsHref} className="ys-nav-link ys-nav-link--accent">
                <FlaskConical size={14} />
                <span>Labs</span>
                <ArrowUpRight size={13} />
              </a>
            </>
          )}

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
        {surface === 'labs' ? (
          <>
            {labsRouteLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="ys-mobile-link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <a
              href={siteHref}
              className="ys-mobile-link"
              onClick={() => setMobileOpen(false)}
            >
              Site Yesode ↗
            </a>
          </>
        ) : (
          <>
            {siteRouteLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="ys-mobile-link"
                onClick={() => setMobileOpen(false)}
              >
                {item.label}
              </Link>
            ))}
            <button
              type="button"
              className="ys-mobile-link"
              onClick={() => handleNav('pillars')}
            >
              {t('header.nav_capabilities')}
            </button>
            <a
              href={labsHref}
              className="ys-mobile-link"
              onClick={() => setMobileOpen(false)}
            >
              Yesode Labs ↗
            </a>
          </>
        )}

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
