import React from 'react';

export default function FraudWarning({ warnings = [] }) {
  if (!warnings.length) return null;
  return (
    <div style={{
      background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10,
      padding: '12px 16px', marginBottom: 16,
    }}>
      <div style={{ fontWeight: 700, color: '#c2410c', marginBottom: 6 }}>
        ⚠️ Potential issues detected
      </div>
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {warnings.map((w, i) => (
          <li key={i} style={{ color: '#9a3412', fontSize: 13, marginBottom: 3 }}>{w}</li>
        ))}
      </ul>
    </div>
  );
}
