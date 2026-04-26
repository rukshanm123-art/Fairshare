import React from 'react';

const ICONS = {
  food:          '🍔',
  transport:     '🚗',
  accommodation: '🏠',
  entertainment: '🎬',
  shopping:      '🛍️',
  utilities:     '💡',
  health:        '🏥',
  travel:        '✈️',
  general:       '📦',
};

export default function CategoryIcon({ category, size = 20 }) {
  return (
    <span style={{ fontSize: size, lineHeight: 1 }} role="img" aria-label={category}>
      {ICONS[category] ?? '📦'}
    </span>
  );
}
