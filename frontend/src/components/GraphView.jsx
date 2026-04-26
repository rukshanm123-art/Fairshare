import React, { useEffect, useRef } from 'react';

/**
 * Simple SVG-based debt graph visualisation.
 * nodes = [{ id, name, balance }]
 * edges = [{ from, to, amount }]
 */
export default function GraphView({ nodes = [], edges = [] }) {
  if (!nodes.length) return (
    <div style={{ textAlign: 'center', color: '#6b7280', padding: 32 }}>
      No data to display
    </div>
  );

  const W = 480, H = 320;
  const cx = W / 2, cy = H / 2, r = Math.min(W, H) * 0.36;

  const positions = nodes.map((n, i) => {
    const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    return { ...n, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  });

  const posMap = Object.fromEntries(positions.map((p) => [p.id, p]));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', borderRadius: 12, background: '#f8fafc' }}>
      {/* Edges */}
      {edges.map((e, i) => {
        const a = posMap[e.from], b = posMap[e.to];
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        return (
          <g key={i}>
            <defs>
              <marker id={`arrow-${i}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                <path d="M0,0 L0,6 L8,3 z" fill="#3b82f6" />
              </marker>
            </defs>
            <line
              x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke="#3b82f6" strokeWidth="1.5" opacity="0.5"
              markerEnd={`url(#arrow-${i})`}
            />
            <text x={mx} y={my - 5} textAnchor="middle" fontSize="10" fill="#1d4ed8" fontWeight="600">
              ${e.amount.toFixed(2)}
            </text>
          </g>
        );
      })}

      {/* Nodes */}
      {positions.map((p) => {
        const isPositive = p.balance > 0;
        const isZero = Math.abs(p.balance) < 0.01;
        const fill = isZero ? '#e5e7eb' : isPositive ? '#dcfce7' : '#fee2e2';
        const stroke = isZero ? '#9ca3af' : isPositive ? '#16a34a' : '#dc2626';
        return (
          <g key={p.id}>
            <circle cx={p.x} cy={p.y} r={28} fill={fill} stroke={stroke} strokeWidth="2" />
            <text x={p.x} y={p.y - 4} textAnchor="middle" fontSize="11" fill="#111827" fontWeight="700">
              {p.name?.split(' ')[0] ?? p.id.slice(0, 6)}
            </text>
            <text x={p.x} y={p.y + 10} textAnchor="middle" fontSize="10" fill={stroke} fontWeight="600">
              {isZero ? '±0' : (isPositive ? '+' : '') + p.balance.toFixed(0)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
