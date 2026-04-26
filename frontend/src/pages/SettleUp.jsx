import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore.js';
import api from '../api/client.js';
import { formatCurrency } from '../utils/formatters.js';
import Avatar from '../components/Avatar.jsx';
import AgeBadge from '../components/AgeBadge.jsx';
import DebtTimeline from '../components/DebtTimeline.jsx';
import GraphView from '../components/GraphView.jsx';

const MODES = [
  { key: 'fastest', label: '⚡ Fastest',  desc: 'Minimum total transactions (optimal algorithm)' },
  { key: 'fair',    label: '⚖️ Fair',     desc: 'Each person pays who they directly owe' },
  { key: 'social',  label: '🤝 Social',   desc: 'Respects relationships — pays frequent creditors first' },
];

export default function SettleUp() {
  const groups       = useAppStore((s) => s.groups);
  const balances     = useAppStore((s) => s.balances);
  const fetchGroups  = useAppStore((s) => s.fetchGroups);
  const fetchBalance = useAppStore((s) => s.fetchBalance);
  const markSettled  = useAppStore((s) => s.markSettled);
  const addNotification = useAppStore((s) => s.addNotification);

  const [groupId, setGroupId] = useState('');
  const [mode, setMode]       = useState('fastest');
  const [settlements, setSettlements] = useState([]);
  const [timeline, setTimeline]       = useState([]);
  const [tab, setTab]                 = useState('settle'); // settle | timeline | graph
  const [loading, setLoading]         = useState(false);
  const [showTrans, setShowTrans]     = useState(false);

  useEffect(() => { fetchGroups(); }, []);

  useEffect(() => {
    if (!groupId) return;
    setLoading(true);
    Promise.all([
      api.get('/settlements', { params: { groupId, mode } }),
      api.get('/settlements/timeline', { params: { groupId } }),
      fetchBalance(groupId),
    ]).then(([s, t]) => {
      setSettlements(s?.settlements ?? []);
      setTimeline(Array.isArray(t) ? t : []);
    }).finally(() => setLoading(false));
  }, [groupId, mode]);

  const balance = balances[groupId];
  const graphNodes = balance?.balances?.map((b) => ({ id: b.userId, name: b.name, balance: b.balance })) ?? [];
  const graphEdges = settlements.map((s) => ({ from: s.from, to: s.to, amount: s.amount }));

  async function handleSettle(s) {
    try {
      await markSettled({
        fromUserId: s.from,
        toUserId: s.to,
        amount: s.amount,
        groupId,
      });
      addNotification(`Settled ${formatCurrency(s.amount)} between ${s.fromName} → ${s.toName}`, 'success');
      setSettlements((prev) => prev.filter((x) => x !== s));
    } catch (err) {
      addNotification('Failed to record settlement', 'error');
    }
  }

  return (
    <div style={{ padding: '32px 40px' }}>
      <h1 style={{ fontSize: 24, fontWeight: 800, color: '#111827', marginBottom: 24 }}>Settle Up</h1>

      {/* Group selector */}
      <div style={{ marginBottom: 24 }}>
        <select value={groupId} onChange={(e) => setGroupId(e.target.value)}
          style={{ padding: '10px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, background: '#fff', minWidth: 220 }}>
          <option value="">Select a group…</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
        </select>
      </div>

      {!groupId && (
        <div style={{ textAlign: 'center', padding: 80, color: '#9ca3af' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
          <div>Select a group to see settlements</div>
        </div>
      )}

      {groupId && (
        <>
          {/* Balance summary */}
          {balance && (
            <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
              {balance.balances?.map((b) => (
                <div key={b.userId} style={{
                  background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10,
                  padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, minWidth: 160,
                }}>
                  <Avatar name={b.name} size={32} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{b.name}</div>
                    <div style={{
                      fontWeight: 700, fontSize: 14,
                      color: b.balance > 0 ? '#16a34a' : b.balance < 0 ? '#dc2626' : '#6b7280',
                    }}>
                      {b.balance >= 0 ? '+' : ''}{formatCurrency(b.balance)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid #e5e7eb', paddingBottom: 0 }}>
            {[
              { key: 'settle',   label: '💸 Settlements' },
              { key: 'timeline', label: '⏱️ Timeline' },
              { key: 'graph',    label: '🕸️ Debt Graph' },
            ].map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)} style={{
                padding: '10px 18px', border: 'none', background: 'none', cursor: 'pointer',
                fontWeight: tab === t.key ? 700 : 400,
                color: tab === t.key ? '#2563eb' : '#6b7280',
                borderBottom: tab === t.key ? '2px solid #2563eb' : '2px solid transparent',
                fontSize: 14, marginBottom: -1,
              }}>{t.label}</button>
            ))}
          </div>

          {/* Settlement tab */}
          {tab === 'settle' && (
            <div>
              {/* Mode picker */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
                {MODES.map((m) => (
                  <button key={m.key} onClick={() => setMode(m.key)} style={{
                    padding: '10px 16px', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer',
                    border: mode === m.key ? '2px solid #2563eb' : '2px solid #e5e7eb',
                    background: mode === m.key ? '#eff6ff' : '#fff',
                    color: mode === m.key ? '#2563eb' : '#374151',
                  }}>
                    <div>{m.label}</div>
                    <div style={{ fontWeight: 400, fontSize: 11, color: '#6b7280', marginTop: 2 }}>{m.desc}</div>
                  </button>
                ))}
              </div>

              {/* Transparency toggle */}
              <button onClick={() => setShowTrans((v) => !v)} style={{
                fontSize: 13, color: '#6b7280', background: '#f3f4f6', border: 'none',
                borderRadius: 8, padding: '6px 14px', cursor: 'pointer', marginBottom: 16,
              }}>
                {showTrans ? '▲ Hide' : '▼ Show'} Calculation Transparency
              </button>

              {showTrans && balance && (
                <div style={{ background: '#f8fafc', border: '1px solid #e5e7eb', borderRadius: 10, padding: 20, marginBottom: 20 }}>
                  <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: '#1e40af' }}>Step-by-Step Breakdown</h3>
                  <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.8 }}>
                    <strong>Step 1 — Net Balances:</strong>
                    <ul style={{ marginTop: 6 }}>
                      {balance.balances?.map((b) => (
                        <li key={b.userId}>{b.name}: {b.balance >= 0 ? '+' : ''}{formatCurrency(b.balance)}</li>
                      ))}
                    </ul>
                    <strong>Step 2 — Algorithm:</strong>{' '}
                    {mode === 'fastest' ? 'DFS backtracking (globally minimal transactions)' :
                     mode === 'fair'    ? 'Direct repayment (each person pays who they owe)' :
                                          'Social mode (frequent creditors prioritised)'}
                    <br />
                    <strong>Result:</strong> {settlements.length} transaction{settlements.length !== 1 ? 's' : ''} needed
                  </div>
                </div>
              )}

              {loading && <div style={{ textAlign: 'center', padding: 40, color: '#6b7280' }}>Calculating…</div>}

              {!loading && settlements.length === 0 && (
                <div style={{ textAlign: 'center', padding: 60, color: '#16a34a' }}>
                  <div style={{ fontSize: 48, marginBottom: 10 }}>🎉</div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>All settled up!</div>
                </div>
              )}

              {settlements.map((s, i) => (
                <div key={i} style={{
                  background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12,
                  padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10,
                }}>
                  <Avatar name={s.fromName} size={38} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>
                      <span style={{ color: '#dc2626' }}>{s.fromName}</span>
                      <span style={{ color: '#6b7280', margin: '0 8px' }}>pays</span>
                      <span style={{ color: '#16a34a' }}>{s.toName}</span>
                    </div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 20, color: '#111827' }}>
                    {formatCurrency(s.amount)}
                  </div>
                  <button onClick={() => handleSettle(s)} style={{
                    background: '#16a34a', color: '#fff', border: 'none', borderRadius: 8,
                    padding: '8px 16px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  }}>
                    Mark Paid ✓
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Timeline tab */}
          {tab === 'timeline' && <DebtTimeline items={timeline} />}

          {/* Graph tab */}
          {tab === 'graph' && <GraphView nodes={graphNodes} edges={graphEdges} />}
        </>
      )}
    </div>
  );
}
