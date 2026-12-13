import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Star } from 'lucide-react';
import type { SupportedLang } from '@yesode/shared/i18n/routes';
import type { ToolDefinition } from './ToolRegistry';

interface LabsHubCardProps {
  app: ToolDefinition;
  lang: SupportedLang;
  isFavorite?: boolean;
  onToggleFavorite?: (slug: string) => void;
  onOpenTool?: (slug: string) => void;
}

export const LabsHubCard: React.FC<LabsHubCardProps> = ({
  app,
  lang,
  isFavorite = false,
  onToggleFavorite,
  onOpenTool,
}) => {
  const Icon = app.icon;
  const favLabel =
    lang === 'pt'
      ? isFavorite
        ? `Remover ${app.name[lang]} dos favoritos`
        : `Favoritar ${app.name[lang]}`
      : lang === 'es'
        ? isFavorite
          ? `Quitar ${app.name[lang]} de favoritos`
          : `Añadir ${app.name[lang]} a favoritos`
        : isFavorite
          ? `Remove ${app.name[lang]} from favorites`
          : `Favorite ${app.name[lang]}`;

  return (
    <div
      className={`group relative flex flex-col justify-between rounded-[var(--labs-radius-lg)] border border-[var(--labs-border)] bg-[var(--labs-surface)] p-5 transition-colors ${app.accentClass.borderHover}`}
    >
      {onToggleFavorite && (
        <button
          type="button"
          onClick={() => onToggleFavorite(app.slug)}
          aria-label={favLabel}
          aria-pressed={isFavorite}
          className="absolute top-4 right-4 p-1.5 rounded-[var(--labs-radius-sm)] text-[var(--labs-text-secondary)] hover:text-[var(--labs-brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--labs-brand)]"
        >
          <Star className={`w-4 h-4 ${isFavorite ? 'fill-[var(--labs-brand)] text-[var(--labs-brand)]' : ''}`} />
        </button>
      )}

      <Link
        to={`/${lang}/${app.slug}`}
        onClick={() => onOpenTool?.(app.slug)}
        className="flex flex-col justify-between h-full focus-visible:outline-none"
      >
        <div>
          <div
            className={`w-10 h-10 rounded-[var(--labs-radius-md)] border flex items-center justify-center mb-4 ${app.accentClass.iconBox}`}
          >
            <Icon className="w-5 h-5" />
          </div>
          <h2
            className={`text-lg font-semibold text-[var(--labs-text-primary)] pr-7 transition-colors ${app.accentClass.titleHover}`}
          >
            {app.name[lang]}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--labs-text-secondary)]">
            {app.description[lang]}
          </p>
        </div>
        <div className={`mt-5 inline-flex items-center gap-1.5 text-sm font-medium ${app.accentClass.arrow}`}>
          <span>{lang === 'en' ? 'Open' : 'Abrir'}</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
      </Link>
    </div>
  );
};
