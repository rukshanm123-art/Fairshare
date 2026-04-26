import React from 'react';
import { useAppStore } from '../store/appStore.js';
import Avatar from './Avatar.jsx';

const NAV = [
  { key: 'dashboard',  label: 'Dashboard',   icon: '📊' },
  { key: 'groups',     label: 'Groups',       icon: '👥' },
  { key: 'expenses',   label: 'Expenses',     icon: '💳' },
  { key: 'analytics',  label: 'Analytics',    icon: '📈' },
  { key: 'settle',     label: 'Settle Up',    icon: '✅' },
];

export default function Sidebar({ page, setPage }) {
  const user            = useAppStore((s) => s.user);
  const socketConnected = useAppStore((s) => s.socketConnected);
  const logout          = useAppStore((s) => s.logout);

  return (
    <aside style={{
      width: 220, background: '#1e40af', color: '#fff',
      display: 'flex', flexDirection: 'column',
      minHeight: '100vh', padding: '24px 0',
    }}>
      {/* Logo */}
      <div style={{ padding: '0 24px 28px', borderBottom: '1px solid #3b5fc0' }}>
        <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5 }}>💰 Fairshare</div>
        <div style={{ fontSize: 12, color: '#93c5fd', marginTop: 4 }}>
          <span style={{
            display: 'inline-block', width: 7, height: 7, borderRadius: '50%',
            background: socketConnected ? '#4ade80' : '#f87171',
            marginRight: 5, verticalAlign: 'middle',
          }} />
          {socketConnected ? 'Live' : 'Offline'}
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '16px 12px' }}>
        {NAV.map((n) => (
          <button
            key={n.key}
            onClick={() => setPage(n.key)}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              width: '100%', padding: '10px 12px', borderRadius: 8,
              background: page === n.key ? '#2563eb' : 'transparent',
              color: page === n.key ? '#fff' : '#bfdbfe',
              border: 'none', cursor: 'pointer', fontSize: 14,
              fontWeight: page === n.key ? 700 : 400,
              marginBottom: 4, textAlign: 'left', transition: 'background 0.15s',
            }}
          >
            <span>{n.icon}</span> {n.label}
          </button>
        ))}
      </nav>

      {/* User */}
      <div style={{
        padding: '16px 20px', borderTop: '1px solid #3b5fc0',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <Avatar name={user?.name ?? '?'} size={34} />
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.name}
          </div>
          <div style={{ fontSize: 11, color: '#93c5fd', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.email}
          </div>
        </div>
        <button
          onClick={logout}
          title="Logout"
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#93c5fd', fontSize: 16 }}
        >
          ⇥
        </button>
      </div>
    </aside>
  );
}
