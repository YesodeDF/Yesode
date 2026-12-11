import React, { useState } from 'react';
import './patterns.css';

export interface MediaView {
  id: string;
  label: string;
  src: string;
  fallbackSrc?: string;
  alt: string;
  width: number;
  height: number;
  scrollable?: boolean;
}

export const MediaReveal: React.FC<{
  views: MediaView[];
  ariaLabel: string;
}> = ({ views, ariaLabel }) => {
  const [activeId, setActiveId] = useState<string>(views[0]?.id ?? '');
  const active = views.find((v) => v.id === activeId) ?? views[0];

  if (!active) return null;

  return (
    <div className="ys-media-reveal">
      {views.length > 1 && (
        <div className="ys-media-reveal__tabs" role="tablist" aria-label={ariaLabel}>
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={view.id === active.id}
              className={`ys-media-reveal__tab ${
                view.id === active.id ? 'ys-media-reveal__tab--active' : ''
              }`}
              onClick={() => setActiveId(view.id)}
            >
              {view.label}
            </button>
          ))}
        </div>
      )}

      <div
        className={`ys-media-reveal__frame ${
          active.scrollable ? 'ys-media-reveal__frame--scrollable' : ''
        }`}
      >
        <picture>
          <source srcSet={active.src} type="image/webp" />
          <img
            src={active.fallbackSrc ?? active.src}
            alt={active.alt}
            width={active.width}
            height={active.height}
            loading="lazy"
            decoding="async"
            className="ys-media-reveal__img"
          />
        </picture>
      </div>
    </div>
  );
};
