import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { trackEvent } from '../../telemetry/analytics.ts';
import { normalizeLang, translateRoutePath } from '../../i18n/SiteRoutes.ts';
import './LanguageSwitcher.scss';

interface LanguageOption {
  code: string;
  label: string;
}

const LANGUAGES: LanguageOption[] = [
  { code: 'pt', label: 'Português' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
];

export const LanguageSwitcher: React.FC = () => {
  const { lang = 'pt' } = useParams<{ lang: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSwitch = (code: string) => {
    setIsOpen(false);
    if (code === lang) return;

    trackEvent('language_change', { from: lang, to: code });

    const newPath = translateRoutePath(location.pathname, normalizeLang(code));
    navigate(`${newPath}${location.search}${location.hash}`);
  };

  return (
    <div className="ys-lang-switcher" ref={dropdownRef}>
      <button
        type="button"
        className={`ys-lang-btn ${isOpen ? 'is-active' : ''}`}
        aria-label="Select Language"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Globe size={18} strokeWidth={1.9} />
      </button>

      {isOpen && (
        <ul className="ys-lang-dropdown">
          {LANGUAGES.map((option) => (
            <li key={option.code}>
              <button
                type="button"
                className={`ys-lang-option ${option.code === lang ? 'is-selected' : ''}`}
                onClick={() => handleSwitch(option.code)}
              >
                <span className="ys-lang-label-full">
                  {i18n.t(`lang.${option.code}`, option.label)}
                </span>
                {option.code === lang && <span className="ys-lang-check">✓</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
