import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Check, Globe, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from '@yesode/shared/theme';
import {
  getStrategicPath,
  normalizeLang,
  translateRoutePath,
} from '@yesode/shared/i18n/routes';
import { scrollToSection, trackEvent } from '@yesode/shared/telemetry';
import { Button, Container } from '@/design-system';
import './SiteLayout.css';

const LANGUAGES = [
  { code: 'pt', short: 'PT', label: 'Português' },
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'es', short: 'ES', label: 'Español' },
] as const;

export const SiteBrandMark: React.FC<{ alt?: string }> = ({ alt = 'Yesode' }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <span className="ys-v2-brand-symbol">
      <img
        src={isDark ? '/brand/yesode-mark-navy.png' : '/brand/yesode-mark-light.png'}
        alt={alt}
        width={50}
        height={50}
        className="ys-v2-brand-symbol__img"
      />
    </span>
  );
};

export const SiteBrandLockup: React.FC<{ forceDark?: boolean; alt?: string }> = ({
  forceDark = false,
  alt = 'Yesode',
}) => {
  const { theme } = useTheme();
  const useDarkLockup = forceDark || theme === 'dark';

  if (useDarkLockup) {
    return (
      <span className="ys-v2-brand" aria-label={alt}>
        <img
          src="/brand/yesode-mark-navy.png"
          alt=""
          aria-hidden="true"
          width={28}
          height={28}
          className="ys-v2-brand__mark"
        />
        <span className="ys-v2-brand__wordmark ys-v2-brand__wordmark--dark">
          yesode<span className="ys-v2-brand__dot">.</span>
        </span>
      </span>
    );
  }

  return (
    <span className="ys-v2-brand" aria-label={alt}>
      <img
        src="/brand/yesode-logo-horizontal.png"
        alt={alt}
        width={132}
        height={30}
        className="ys-v2-brand__horizontal"
      />
    </span>
  );
};

export const SiteHeader: React.FC<{ labsBaseUrl?: string }> = ({
  labsBaseUrl = 'https://labs.yesode.com',
}) => {
  const { t } = useTranslation();
  const { lang: rawLang = 'pt' } = useParams<{ lang: string }>();
  const lang = normalizeLang(rawLang);
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const isHome = location.pathname === `/${lang}` || location.pathname === `/${lang}/`;
  const cleanLabsBase = labsBaseUrl.replace(/\/+$/, '');
  const labsHref = `${cleanLabsBase}/${lang}`;

  const routeLinks = [
    { to: getStrategicPath(lang, 'enterprise'), label: t('header.nav_enterprise') },
    { to: getStrategicPath(lang, 'business'), label: t('header.nav_business') },
    { to: getStrategicPath(lang, 'cases'), label: t('header.nav_cases') },
    { to: getStrategicPath(lang, 'about'), label: t('header.nav_about') },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const handleAnchor = (sectionId: string) => {
    setDrawerOpen(false);
    trackEvent('nav_link_click', { target: sectionId });
    if (!isHome) {
      navigate(`/${lang}#${sectionId}`);
    } else {
      scrollToSection(sectionId);
    }
  };

  const handleCta = () => {
    setDrawerOpen(false);
    trackEvent('cta_header_click');
    if (!isHome) {
      navigate(`/${lang}#contact`);
    } else {
      scrollToSection('contact');
    }
  };

  const handleLanguageChange = (code: string) => {
    setLangMenuOpen(false);
    if (code === lang) return;
    trackEvent('language_change', { from: lang, to: code });
    const nextPath = translateRoutePath(location.pathname, normalizeLang(code));
    navigate(`${nextPath}${location.search}${location.hash}`);
  };

  const activeLang = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];

  return (
    <>
      <header className={`ys-v2-header ${scrolled ? 'ys-v2-header--scrolled' : ''}`}>
        <Container className="ys-v2-header__inner">
          <Link to={`/${lang}`} aria-label="Yesode" className="ys-v2-brand">
            <SiteBrandMark alt="Yesode" />
          </Link>

          <nav className="ys-v2-nav" aria-label={t('header.nav_aria')}>
            {routeLinks.map((item) => {
              const isActive = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`ys-v2-nav__link ${isActive ? 'ys-v2-nav__link--active' : ''}`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              className="ys-v2-nav__link"
              onClick={() => handleAnchor('pillars')}
            >
              {t('header.nav_capabilities')}
            </button>
            <a
              href={labsHref}
              className="ys-v2-nav__link ys-v2-nav__link--accent"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>Labs</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </nav>

          <div className="ys-v2-header__actions">
            <div className="ys-v2-lang" ref={langMenuRef}>
              <button
                type="button"
                className="ys-v2-icon-btn"
                aria-label="Select language"
                aria-expanded={langMenuOpen}
                aria-haspopup="listbox"
                onClick={() => setLangMenuOpen((v) => !v)}
              >
                <Globe size={15} aria-hidden="true" />
                <span>{activeLang.short}</span>
              </button>
              {langMenuOpen && (
                <ul className="ys-v2-lang__menu" role="listbox">
                  {LANGUAGES.map((opt) => (
                    <li key={opt.code} role="option" aria-selected={opt.code === lang}>
                      <button
                        type="button"
                        className={`ys-v2-lang__option ${
                          opt.code === lang ? 'ys-v2-lang__option--active' : ''
                        }`}
                        onClick={() => handleLanguageChange(opt.code)}
                      >
                        <span>{opt.label}</span>
                        {opt.code === lang && <Check size={14} aria-hidden="true" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              className="ys-v2-icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Black Mode'}
              title={theme === 'dark' ? 'Light Mode' : 'Black Mode'}
            >
              {theme === 'dark' ? (
                <Sun size={16} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Moon size={16} strokeWidth={2} aria-hidden="true" />
              )}
            </button>

            <Button
              variant="editorial"
              size="sm"
              className="ys-v2-header__cta"
              onClick={handleCta}
            >
              <span>{t('header.cta')}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Button>

            <button
              type="button"
              className="ys-v2-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="ys-mobile-drawer"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          </div>
        </Container>
      </header>

      {drawerOpen && (
        <div
          className="ys-v2-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            id="ys-mobile-drawer"
            className="ys-v2-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t('header.nav_aria')}
          >
            <div>
              <div className="ys-v2-drawer__head">
                <Link to={`/${lang}`} onClick={() => setDrawerOpen(false)} aria-label="Yesode">
                  <SiteBrandMark alt="Yesode" />
                </Link>
                <button
                  type="button"
                  className="ys-v2-icon-btn"
                  aria-label="Close menu"
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <nav className="ys-v2-drawer__nav" aria-label={t('header.nav_aria')}>
                {routeLinks.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="ys-v2-drawer__link"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                ))}
                <button
                  type="button"
                  className="ys-v2-drawer__link"
                  onClick={() => handleAnchor('pillars')}
                >
                  <span>{t('header.nav_capabilities')}</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </button>
                <a
                  href={labsHref}
                  className="ys-v2-drawer__link"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setDrawerOpen(false)}
                >
                  <span>Yesode Labs</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              </nav>
            </div>

            <div className="ys-v2-drawer__footer">
              <Button variant="editorial" fullWidth onClick={handleCta}>
                <span>{t('header.cta')}</span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
