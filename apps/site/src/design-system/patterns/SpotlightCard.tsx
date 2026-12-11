import React, { useRef } from 'react';
import './patterns.css';

export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--ys-spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--ys-spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      className={`ys-spot-card ${className}`.trim()}
    >
      <div className="ys-spot-card__content">{children}</div>
    </div>
  );
};
