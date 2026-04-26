import React from 'react';
import { initials } from '../utils/formatters.js';

const COLORS = [
  ['#2563eb','#dbeafe'],['#7c3aed','#ede9fe'],['#db2777','#fce7f3'],
  ['#d97706','#fef3c7'],['#16a34a','#dcfce7'],['#0891b2','#cffafe'],
];

function colorFor(name = '') {
  const code = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  return COLORS[code % COLORS.length];
}

export default function Avatar({ name = '', size = 36, className = '' }) {
  const [fg, bg] = colorFor(name);
  return (
    <div
      className={`avatar ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: bg,
        color: fg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 700,
        fontSize: size * 0.38,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {initials(name)}
    </div>
  );
}
