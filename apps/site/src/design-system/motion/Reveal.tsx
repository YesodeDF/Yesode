import React, { useEffect, useRef } from 'react';
import './motion.css';

/**
 * SSR-safe progressive scroll reveal.
 * Renders fully visible in static SSR HTML so crawlers and initial paint are never blocked.
 * On the client, elements below the fold smoothly animate in once they intersect the viewport.
 */
export const Reveal: React.FC<{
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}> = ({ children, delayMs = 0, className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top <= window.innerHeight * 0.94) return;

    el.classList.add('ys-reveal--pending');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          el.classList.remove('ys-reveal--pending');
          el.classList.add('ys-reveal--visible');
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      el.classList.remove('ys-reveal--pending');
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`ys-reveal ${className}`.trim()}
      style={delayMs > 0 ? { transitionDelay: `${Math.min(delayMs, 360)}ms` } : undefined}
    >
      {children}
    </div>
  );
};
