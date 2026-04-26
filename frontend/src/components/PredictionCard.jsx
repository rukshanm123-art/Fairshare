import React from 'react';
import { confidenceLabel } from '../utils/predictions.js';

export default function PredictionCard({ prediction }) {
  if (!prediction) return null;
  const conf = confidenceLabel(prediction.confidence ?? 0);
  return (
    <div style={{
      background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10,
      padding: '12px 16px', marginBottom: 12,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 600, color: '#1e40af', fontSize: 13 }}>
          🤖 AI Suggestion
        </span>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 99,
          background: conf.color + '22', color: conf.color,
        }}>
          {conf.label} confidence
        </span>
      </div>
      {prediction.suggestedPayer && (
        <p style={{ margin: '6px 0 0', fontSize: 13, color: '#1e3a5f' }}>
          Suggested payer: <strong>{prediction.suggestedPayer}</strong>
        </p>
      )}
      {prediction.suggestedSplitType && (
        <p style={{ margin: '4px 0 0', fontSize: 13, color: '#1e3a5f' }}>
          Suggested split: <strong>{prediction.suggestedSplitType}</strong>
        </p>
      )}
    </div>
  );
}
