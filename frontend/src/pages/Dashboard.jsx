import React, { useEffect } from 'react';
import { useAppStore } from '../store/appStore.js';
import { formatCurrency } from '../utils/formatters.js';
import Avatar from '../components/Avatar.jsx';

export default function Dashboard({ setPage }) {
  const user         = useAppStore((s) => s.user);
  const groups       = useAppStore((s) => s.groups);
  const expenses     = useAppStore((s) => s.expenses);
  const fetchGroups  = useAppStore((s) => s.fetchGroups);
  const fetchExpenses = useAppStore((s) => s.fetchExpenses);

  useEffect(() => {
    fetchGroups();
    fetchExpenses({ limit: 5 });
  }, []);

  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const recent = expenses.slice(0, 5);

  return (
    <div style={{ padding: '32px 40px' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800, color: '#111827', marginBottom: 4 }}>
        Welcome back, {user?.name?.split(' ')[0]} 👋
      </h1>
      <p style={{ color: '#6b7280', marginBottom: 32 }}>Here's your financial overview</p>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 32 }}>
        {[
          { label: 'Total Groups',   value: groups.length,              icon: '👥', color: '#2563eb' },
          { label: 'Total Expenses', value: formatCurrency(totalExpenses), icon: '💳', color: '#7c3aed' },
          { label: 'Expenses This Month', value: expenses.length,       icon: '📊', color: '#d97706' },
        ].map((s) => (
          <div key={s.label} style={{
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12,
            padding: '20px 24px', display: 'flex', alignItems: 'center', gap: 16,
          }}>
            <div style={{
              width: 46, height: 46, borderRadius: 12,
              background: s.color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 22,
            }}>{s.icon}</div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111827' }}>{s.value}</div>
              <div style={{ fontSize: 13, color: '#6b7280' }}>{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {/* Groups */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: 0 }}>Your Groups</h2>
            <button onClick={() => setPage('groups')}
              style={{ fontSize: 13, color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer' }}>
              View all →
            </button>
          </div>
          {groups.length === 0 && <p style={{ color: '#9ca3af', fontSize: 14 }}>No groups yet</p>}
          {groups.slice(0, 4).map((g) => (
            <div key={g.id} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 0', borderBottom: '1px solid #f3f4f6',
            }}>
              <div style={{ fontSize: 24 }}>{g.emoji}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{g.name}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{g.members?.length ?? 0} members</div>
              </div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{g._count?.expenses ?? 0} expenses</div>
            </div>
          ))}
        </div>

        {/* Recent expenses */}
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: 0 }}>Recent Expenses</h2>
            <button onClick={() => setPage('expenses')}
              style={{ fontSize: 13, color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer' }}>
              View all →
            </button>
          </div>
          {recent.length === 0 && <p style={{ color: '#9ca3af', fontSize: 14 }}>No expenses yet</p>}
          {recent.map((e) => (
            <div key={e.id} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '10px 0', borderBottom: '1px solid #f3f4f6',
            }}>
              <Avatar name={e.paidBy?.name ?? '?'} size={32} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{e.description}</div>
                <div style={{ fontSize: 11, color: '#6b7280' }}>{e.paidBy?.name}</div>
              </div>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#111827' }}>
                {formatCurrency(e.amount, e.currency)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
