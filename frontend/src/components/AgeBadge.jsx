import React from 'react';
import { ageDays, ageBadgeProps } from '../utils/formatters.js';

export default function AgeBadge({ date }) {
  const days  = ageDays(date);
  const props = ageBadgeProps(days);
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 600,
        padding: '2px 7px',
        borderRadius: 99,
        background: props.bg,
        color: props.color,
        whiteSpace: 'nowrap',
      }}
    >
      {props.label}
    </span>
  );
}
