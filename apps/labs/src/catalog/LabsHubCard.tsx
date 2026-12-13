import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';
import type { LabsHubAppItem } from './LabsHubCatalog';

interface LabsHubCardProps {
  app: LabsHubAppItem;
  lang: SupportedLang;
}

export const LabsHubCard: React.FC<LabsHubCardProps> = ({ app, lang }) => {
  const Icon = app.icon;

  return (
    <Link
      to={`/${lang}/${app.slug}`}
      className={`group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-transparent p-6 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-gold)] ${app.accentClass.borderHover}`}
    >
      <div>
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center mb-4 ${app.accentClass.iconBox}`}
        >
          <Icon className="w-5 h-5" />
        </div>
        <h2
          className={`text-lg font-semibold text-[var(--text-primary)] transition-colors ${app.accentClass.titleHover}`}
        >
          {app.titles[lang]}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
          {app.descriptions[lang]}
        </p>
      </div>
      <div className={`mt-5 inline-flex items-center gap-1.5 text-sm font-medium ${app.accentClass.arrow}`}>
        <span>{lang === 'pt' ? 'Abrir' : lang === 'es' ? 'Abrir' : 'Open'}</span>
        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
};
