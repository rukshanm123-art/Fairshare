import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, BarElement, ArcElement,
  PointElement, LineElement, Tooltip, Legend,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import { useAppStore } from '../store/appStore.js';
import api from '../api/client.js';
import { formatCurrency } from '../utils/formatters.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, PointElement, LineElement, Tooltip, Legend);

const CAT_COLORS = ['#2563eb','#7c3aed','#db2777','#d97706','#16a34a','#0891b2','#9333ea','#ea580c','#475569'];

export default function Analytics() {
  const groups      = useAppStore((s) => s.groups);
  const fetchGroups = useAppStore((s) => s.fetchGroups);

  const [summary,  setSummary]  = useState(null);
  const [monthly,  setMonthly]  = useState([]);
  const [cats,     setCats]     = useState([]);
  const [groupId,  setGroupId]  = useState('');
  const [loading,  setLoading]  = useState(true);

  useEffect(() => { fetchGroups(); }, []);

  useEffect(() => {
    setLoading(true);
    const p = groupId ? { groupId } : {};
    Promise.all([
      api.get('/analytics/summary'),
      api.get('/analytics/monthly', { params: p }),
      api.get('/analytics/categories', { params: p }),
    ]).then(([s, m, c]) => {
      setSummary(s);
      setMonthly(Array.isArray(m) ? m : []);
      setCats(Array.isArray(c) ? c : []);
    }).finally(() => setLoading(false));
  }, [groupId]);

  const monthlyChart = {
    labels: monthly.map((m) => m.month),
    datasets: [{
      label: 'Expenses',
      data: monthly.map((m) => m.total),
      backgroundColor: '#3b82f6',
      borderRadius: 6,
    }],
  };

  const catChart = {
    labels: cats.map((c) => c.category),
    datasets: [{
      data: cats.map((c) => c.total),
      backgroundColor: CAT_COLORS,
      borderWidth: 0,
    }],
  };

  const chartOpts = { plugins: { legend: { display: false } }, maintainAspectRatio: true };

  return (
    <div style={{ padding: '32px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: '#111827', margin: 0 }}>Analytics</h1>
        <select value={groupId} onChange={(e) => setGroupId(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, background: '#fff' }}>
          <option value="">All Groups</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
        </select>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 60, color: '#6b7280' }}>Loading analytics…</div>
      ) : (
        <>
          {/* Summary stats */}
          {summary && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 32 }}>
              {[
                { label: 'Total Expenses',  value: formatCurrency(summary.totalExpenses), icon: '💳', color: '#2563eb' },
                { label: '# Transactions',  value: summary.expenseCount,                  icon: '📝', color: '#7c3aed' },
                { label: 'Settlements',     value: summary.settlementCount,               icon: '✅', color: '#16a34a' },
                { label: 'Groups',          value: summary.groupCount,                    icon: '👥', color: '#d97706' },
              ].map((s) => (
                <div key={s.label} style={{
                  background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: '18px 20px',
                  display: 'flex', alignItems: 'center', gap: 14,
                }}>
                  <div style={{ fontSize: 26, width: 44, height: 44, background: s.color + '18', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {s.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 800, color: '#111827' }}>{s.value}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{s.label}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 24, marginBottom: 24 }}>
            {/* Monthly bar */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 20, color: '#111827' }}>Monthly Spending</h2>
              {monthly.length > 0
                ? <Bar data={monthlyChart} options={chartOpts} />
                : <p style={{ color: '#9ca3af', textAlign: 'center', padding: 40 }}>No data yet</p>}
            </div>

            {/* Category doughnut */}
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 20, color: '#111827' }}>By Category</h2>
              {cats.length > 0 ? (
                <>
                  <Doughnut data={catChart} options={{ ...chartOpts, plugins: { legend: { display: true, position: 'bottom' } } }} />
                  <div style={{ marginTop: 16 }}>
                    {cats.slice(0, 5).map((c, i) => (
                      <div key={c.category} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                        <span style={{ color: CAT_COLORS[i % CAT_COLORS.length], fontWeight: 600 }}>● {c.category}</span>
                        <span style={{ color: '#374151' }}>{formatCurrency(c.total)}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : <p style={{ color: '#9ca3af', textAlign: 'center', padding: 40 }}>No data yet</p>}
            </div>
          </div>

          {/* Net balance per group */}
          {summary?.netBalance?.perGroup?.length > 0 && (
            <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#111827' }}>Your Balance per Group</h2>
              {summary.netBalance.perGroup.map((g) => (
                <div key={g.groupId} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 0', borderBottom: '1px solid #f3f4f6',
                }}>
                  <span style={{ fontSize: 20 }}>{g.groupEmoji}</span>
                  <span style={{ flex: 1, fontWeight: 500 }}>{g.groupName}</span>
                  <span style={{
                    fontWeight: 700, fontSize: 15,
                    color: g.balance > 0 ? '#16a34a' : g.balance < 0 ? '#dc2626' : '#6b7280',
                  }}>
                    {g.balance >= 0 ? '+' : ''}{formatCurrency(g.balance)}
                  </span>
                  <span style={{ fontSize: 12, color: '#6b7280' }}>
                    {g.balance > 0 ? 'you are owed' : g.balance < 0 ? 'you owe' : 'settled'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
