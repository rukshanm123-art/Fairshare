import React, { useState, useEffect } from 'react';
import { useAppStore } from './store/appStore.js';
import { useSocket } from './hooks/useSocket.js';
import Sidebar from './components/Sidebar.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Groups from './pages/Groups.jsx';
import Expenses from './pages/Expenses.jsx';
import Analytics from './pages/Analytics.jsx';
import SettleUp from './pages/SettleUp.jsx';

function Notifications() {
  const notifications    = useAppStore((s) => s.notifications);
  const removeNotification = useAppStore((s) => s.removeNotification);

  useEffect(() => {
    notifications.forEach((n) => {
      const t = setTimeout(() => removeNotification(n.id), 4000);
      return () => clearTimeout(t);
    });
  }, [notifications]);

  return (
    <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {notifications.map((n) => (
        <div key={n.id} onClick={() => removeNotification(n.id)} style={{
          background: n.type === 'error' ? '#fee2e2' : n.type === 'success' ? '#dcfce7' : '#eff6ff',
          color:      n.type === 'error' ? '#b91c1c' : n.type === 'success' ? '#15803d' : '#1d4ed8',
          border:     `1px solid ${n.type === 'error' ? '#fca5a5' : n.type === 'success' ? '#86efac' : '#bfdbfe'}`,
          padding: '12px 18px', borderRadius: 10, fontSize: 14, fontWeight: 500,
          boxShadow: '0 4px 16px #0002', cursor: 'pointer', maxWidth: 320, animation: 'slideIn 0.2s ease',
        }}>
          {n.msg}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const user           = useAppStore((s) => s.user);
  const activeGroupId  = useAppStore((s) => s.activeGroupId);
  const [page, setPage] = useState('dashboard');

  // Socket connection — pass active group to join its room
  useSocket(activeGroupId);

  if (!user) return <Login />;

  const pages = {
    dashboard: <Dashboard setPage={setPage} />,
    groups:    <Groups setPage={setPage} />,
    expenses:  <Expenses />,
    analytics: <Analytics />,
    settle:    <SettleUp />,
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f9fafb', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <Sidebar page={page} setPage={setPage} />
      <main style={{ flex: 1, overflowY: 'auto' }}>
        {pages[page] ?? pages.dashboard}
      </main>
      <Notifications />
    </div>
  );
}
