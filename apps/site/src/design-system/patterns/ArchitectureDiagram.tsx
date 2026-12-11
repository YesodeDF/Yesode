import React, { useState } from 'react';
import './patterns.css';

export interface ArchitectureNode {
  id: string;
  label: string;
  sublabel: string;
  eyebrow: string;
  title: string;
  description: string;
  guarantees: string[];
  x: number;
  y: number;
}

export const ArchitectureDiagram: React.FC<{
  nodes: ArchitectureNode[];
  coreTitle: string;
  coreSubtitle: string;
  disclaimer: string;
}> = ({ nodes, coreTitle, coreSubtitle, disclaimer }) => {
  const [activeId, setActiveId] = useState<string>(nodes[0]?.id ?? '');
  const active = nodes.find((n) => n.id === activeId) ?? nodes[0];

  const coreX = 270;
  const coreY = 148;

  return (
    <div className="ys-arch">
      <div className="ys-arch__canvas-wrap">
        <svg
          className="ys-arch__svg"
          viewBox="0 0 540 296"
          role="img"
          aria-label={coreTitle}
        >
          {/* Animated data paths connecting each node border cleanly to the Yesode Core */}
          {nodes.map((node) => {
            const isActive = node.id === active?.id;
            const isLeft = node.x < coreX;
            const startX = isLeft ? node.x + 66 : node.x - 66;
            const endX = isLeft ? coreX - 78 : coreX + 78;
            const midX = (startX + endX) / 2;
            const d = `M ${startX} ${node.y} C ${midX} ${node.y} ${midX} ${coreY} ${endX} ${coreY}`;
            return (
              <path
                key={`edge-${node.id}`}
                d={d}
                className={`ys-arch__edge ${isActive ? 'ys-arch__edge--active' : ''}`}
              />
            );
          })}

          {/* Central Yesode Integration Core */}
          <g transform={`translate(${coreX - 78}, ${coreY - 34})`}>
            <rect className="ys-arch__core-rect" width="156" height="68" rx="14" />
            <text className="ys-arch__core-title" x="78" y="30" textAnchor="middle">
              {coreTitle}
            </text>
            <text className="ys-arch__core-sub" x="78" y="48" textAnchor="middle">
              {coreSubtitle}
            </text>
          </g>

          {/* Interactive Domain Nodes */}
          {nodes.map((node) => {
            const isActive = node.id === active?.id;
            return (
              <g
                key={node.id}
                className="ys-arch__node-btn"
                data-active={isActive ? 'true' : 'false'}
                transform={`translate(${node.x - 66}, ${node.y - 26})`}
                onClick={() => setActiveId(node.id)}
                role="button"
                tabIndex={0}
                aria-pressed={isActive}
                aria-label={`${node.label} — ${node.sublabel}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveId(node.id);
                  }
                }}
              >
                <rect className="ys-arch__node-rect" width="132" height="52" rx="12" />
                <text className="ys-arch__node-title" x="66" y="24" textAnchor="middle">
                  {node.label}
                </text>
                <text className="ys-arch__node-sub" x="66" y="40" textAnchor="middle">
                  {node.sublabel}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Touch-friendly pill selector for fast mobile/keyboard exploration */}
        <div className="ys-arch__pills" role="tablist" aria-label={coreTitle}>
          {nodes.map((node) => (
            <button
              key={`pill-${node.id}`}
              type="button"
              role="tab"
              aria-selected={node.id === active?.id}
              className={`ys-arch__pill ${node.id === active?.id ? 'ys-arch__pill--active' : ''}`}
              onClick={() => setActiveId(node.id)}
            >
              {node.label}
            </button>
          ))}
        </div>
      </div>

      {active && (
        <aside className="ys-arch__inspector" aria-live="polite">
          <div>
            <span className="ys-arch__inspector-eyebrow">{active.eyebrow}</span>
            <h3 className="ys-arch__inspector-title">{active.title}</h3>
            <p className="ys-arch__inspector-desc">{active.description}</p>
            <ul className="ys-arch__inspector-list">
              {active.guarantees.map((item) => (
                <li key={item}>
                  <span className="ys-arch__inspector-dot" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="ys-arch__disclaimer">{disclaimer}</p>
        </aside>
      )}
    </div>
  );
};
