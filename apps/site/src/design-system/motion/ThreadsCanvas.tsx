import React, { useEffect, useRef, useState } from 'react';
import './motion.css';

/**
 * Architectural precision geometry for the Hero section.
 * Zero WebGL overhead, crisp vector geometry on any DPI, pauses when outside viewport,
 * and falls back cleanly to static technical drawing under prefers-reduced-motion.
 */
export const ThreadsCanvas: React.FC<{ className?: string }> = ({ className = '' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(Boolean(entries[0]?.isIntersecting));
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`ys-threads ${inView ? '' : 'ys-threads--paused'} ${className}`.trim()}
      aria-hidden="true"
    >
      <svg className="ys-threads__svg" viewBox="0 0 480 480" role="presentation">
        {/* Coordinate crosshairs */}
        <line className="ys-threads__axis" x1="240" y1="24" x2="240" y2="456" />
        <line className="ys-threads__axis" x1="24" y1="240" x2="456" y2="240" />
        <line className="ys-threads__axis" x1="88" y1="88" x2="392" y2="392" strokeOpacity="0.45" />
        <line className="ys-threads__axis" x1="392" y1="88" x2="88" y2="392" strokeOpacity="0.45" />

        {/* Concentric architectural orbital rings */}
        <circle className="ys-threads__ring" cx="240" cy="240" r="204" />
        <circle className="ys-threads__ring ys-threads__ring--accent" cx="240" cy="240" r="204" strokeWidth="2" />
        <circle className="ys-threads__ring" cx="240" cy="240" r="154" />
        <circle className="ys-threads__ring ys-threads__ring--dashed" cx="240" cy="240" r="154" />
        <circle className="ys-threads__ring" cx="240" cy="240" r="102" />
        <circle className="ys-threads__ring ys-threads__ring--accent" cx="240" cy="240" r="102" strokeWidth="1.75" />
        <circle className="ys-threads__ring" cx="240" cy="240" r="48" />

        {/* Architectural domain connectors */}
        <path
          d="M 96 140 L 240 138 L 348 132 L 384 240 L 342 346 L 240 342 L 132 346 L 86 240 Z"
          fill="none"
          stroke="var(--ys-s-accent-text)"
          strokeWidth="1"
          strokeOpacity="0.32"
        />

        {/* Core & domain vertices */}
        <circle className="ys-threads__pulse" cx="240" cy="240" r="7" />
        <circle className="ys-threads__node" cx="240" cy="36" r="5" />
        <circle className="ys-threads__node" cx="394" cy="240" r="5" />
        <circle className="ys-threads__node" cx="240" cy="444" r="5" />
        <circle className="ys-threads__node" cx="86" cy="240" r="5" />
        <circle className="ys-threads__node" cx="348" cy="132" r="4" />
        <circle className="ys-threads__node" cx="132" cy="346" r="4" />

        {/* Subtle technical axis annotations */}
        <text className="ys-threads__label" x="252" y="40">ARCHITECTURE</text>
        <text className="ys-threads__label" x="358" y="124">DOMAINS</text>
        <text className="ys-threads__label" x="404" y="243">CORE</text>
        <text className="ys-threads__label" x="252" y="448">RELIABILITY</text>
        <text className="ys-threads__label" x="34" y="232">SYSTEMS</text>
      </svg>
    </div>
  );
};
