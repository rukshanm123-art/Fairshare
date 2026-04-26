import React, { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore.js';
import { GROUP_EMOJIS } from '../utils/formatters.js';
import Avatar from '../components/Avatar.jsx';

export default function Groups({ setPage }) {
  const groups       = useAppStore((s) => s.groups);
  const fetchGroups  = useAppStore((s) => s.fetchGroups);
  const addGroup     = useAppStore((s) => s.addGroup);
  const addMember    = useAppStore((s) => s.addMember);
  const setActiveGroup = useAppStore((s) => s.setActiveGroup);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName]             = useState('');
  const [emoji, setEmoji]           = useState('💰');
  const [saving, setSaving]         = useState(false);

  const [addMemberGroupId, setAddMemberGroupId] = useState(null);
  const [memberEmail, setMemberEmail]           = useState('');

  useEffect(() => { fetchGroups(); }, []);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await addGroup({ name: name.trim(), emoji });
      setName(''); setEmoji('💰'); setShowCreate(false);
    } finally { setSaving(false); }
  }

  async function handleAddMember(e) {
    e.preventDefault();
    if (!memberEmail.trim()) return;
    try {
      await addMember(addMemberGroupId, memberEmail.trim());
      setMemberEmail(''); setAddMemberGroupId(null);
    } catch {}
  }

  return (
    <div style={{ padding: '32px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: '#111827', margin: 0 }}>Groups</h1>
        <button onClick={() => setShowCreate(true)} style={{
          background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8,
          padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer',
        }}>
          + New Group
        </button>
      </div>

      {/* Create modal */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, background: '#0009', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleCreate} style={{ background: '#fff', borderRadius: 14, padding: 32, width: 380, boxShadow: '0 20px 60px #0003' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 18, fontWeight: 700 }}>Create Group</h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {GROUP_EMOJIS.map((em) => (
                <button key={em} type="button" onClick={() => setEmoji(em)} style={{
                  fontSize: 22, padding: 6, borderRadius: 8, cursor: 'pointer',
                  border: emoji === em ? '2px solid #2563eb' : '2px solid transparent',
                  background: emoji === em ? '#eff6ff' : '#f3f4f6',
                }}>{em}</button>
              ))}
            </div>
            <input
              value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Group name (e.g. Trip to Bali)"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button type="button" onClick={() => setShowCreate(false)} style={{ flex: 1, padding: 10, border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={saving} style={{ flex: 1, padding: 10, background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Creating…' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add member modal */}
      {addMemberGroupId && (
        <div style={{ position: 'fixed', inset: 0, background: '#0009', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <form onSubmit={handleAddMember} style={{ background: '#fff', borderRadius: 14, padding: 32, width: 360, boxShadow: '0 20px 60px #0003' }}>
            <h2 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>Add Member</h2>
            <input
              value={memberEmail} onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="Member's email address"
              type="email"
              style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button type="button" onClick={() => setAddMemberGroupId(null)} style={{ flex: 1, padding: 10, border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" style={{ flex: 1, padding: 10, background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Add</button>
            </div>
          </form>
        </div>
      )}

      {/* Group cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
        {groups.map((g) => (
          <div key={g.id} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12, padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <div style={{ fontSize: 32 }}>{g.emoji}</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{g.name}</div>
                <div style={{ fontSize: 12, color: '#6b7280' }}>{g.members?.length ?? 0} members · {g._count?.expenses ?? 0} expenses</div>
              </div>
            </div>

            {/* Members avatars */}
            <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
              {(g.members ?? []).map((m) => (
                <div key={m.userId} title={m.user?.name}>
                  <Avatar name={m.user?.name ?? '?'} size={30} />
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => { setActiveGroup(g.id); setPage('expenses'); }} style={{
                flex: 1, padding: '8px 0', background: '#eff6ff', color: '#2563eb',
                border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              }}>
                View Expenses
              </button>
              <button onClick={() => setAddMemberGroupId(g.id)} style={{
                padding: '8px 14px', background: '#f3f4f6', color: '#374151',
                border: 'none', borderRadius: 8, fontSize: 13, cursor: 'pointer',
              }}>
                + Member
              </button>
            </div>
          </div>
        ))}
      </div>

      {groups.length === 0 && (
        <div style={{ textAlign: 'center', padding: 80, color: '#9ca3af' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>👥</div>
          <div style={{ fontSize: 16 }}>No groups yet. Create one to get started!</div>
        </div>
      )}
    </div>
  );
}
