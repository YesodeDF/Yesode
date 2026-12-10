import React, { useEffect, useRef, useState } from 'react';
import './reactbits.css';

export const AuroraBackground: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`rb-aurora ${className}`}>
    <div className="rb-aurora__layer" aria-hidden="true" />
    <div className="relative z-[1]">{children}</div>
  </div>
);

export const DotGridBackground: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`rb-dotgrid ${className}`}>
    <div className="rb-dotgrid__pattern" aria-hidden="true" />
    <div className="relative z-[1]">{children}</div>
  </div>
);

export const SpotlightCard: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--rb-spot-x', `${e.clientX - rect.left}px`);
    el.style.setProperty('--rb-spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div ref={ref} onMouseMove={handleMove} onClick={onClick} className={`rb-spotlight ${className}`}>
      {children}
    </div>
  );
};

export const ShinyText: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <span className={`rb-shiny ${className}`}>{children}</span>
);

export const BlurText: React.FC<{
  text: string;
  className?: string;
  as?: 'span' | 'h1' | 'h2' | 'p';
}> = ({ text, className = '', as: Tag = 'span' }) => {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;
    setVisible(false);
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const words = text.split(' ');
  return (
    <Tag ref={ref as React.RefObject<never>} className={className}>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <span
            className={`rb-blur-word ${visible ? 'rb-blur-word--visible' : 'rb-blur-word--hidden'}`}
            style={{ transitionDelay: `${Math.min(idx * 35, 280)}ms` }}
          >
            {word}
          </span>
          {idx < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </Tag>
  );
};

export const MagneticButton: React.FC<{
  children: React.ReactNode;
  className?: string;
  strength?: number;
}> = ({ children, className = '', strength = 0.22 }) => {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleLeave = () => {
    if (ref.current) ref.current.style.transform = 'translate3d(0, 0, 0)';
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`rb-magnetic ${className}`}
    >
      {children}
    </div>
  );
};

const CIPHER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export const DecryptedText: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  const [display, setDisplay] = useState(text);
  const ref = useRef<HTMLSpanElement>(null);
  const ranRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;

    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || ranRef.current) return;
        ranRef.current = true;
        obs.disconnect();

        let step = 0;
        const totalSteps = Math.max(6, Math.min(12, text.length));
        const timer = window.setInterval(() => {
          step++;
          const revealed = Math.floor((step / totalSteps) * text.length);
          const next = text
            .split('')
            .map((ch, idx) => {
              if (ch === ' ' || idx < revealed) return ch;
              return CIPHER[Math.floor(Math.random() * CIPHER.length)];
            })
            .join('');
          setDisplay(next);
          if (step >= totalSteps) {
            window.clearInterval(timer);
            setDisplay(text);
          }
        }, 28);
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [text]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
};
