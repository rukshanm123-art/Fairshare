import React from 'react';
import AgeBadge from './AgeBadge.jsx';
import { formatCurrency } from '../utils/formatters.js';

export default function DebtTimeline({ items = [] }) {
  if (!items.length) return (
    <div style={{ textAlign: 'center', color: '#6b7280', padding: 32 }}>
      No outstanding debts 🎉
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((item, i) => (
        <div key={i} style={{
          background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10,
          padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14, color: '#111827' }}>
              {item.fromName} <span style={{ color: '#6b7280' }}>owes</span> {item.toName}
            </div>
            <div style={{ fontSize: 13, color: '#6b7280', marginTop: 2 }}>
              {item.description || 'Settlement'}
            </div>
          </div>
          <AgeBadge date={item.date} />
          <div style={{ fontWeight: 700, color: '#dc2626', fontSize: 15 }}>
            {formatCurrency(item.amount, item.currency)}
          </div>
          {item.overdue && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 7px', borderRadius: 99,
              background: '#fee2e2', color: '#b91c1c',
            }}>
              OVERDUE
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
