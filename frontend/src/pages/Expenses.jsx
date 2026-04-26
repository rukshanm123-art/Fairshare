import React, { useEffect, useState, useMemo } from 'react';
import { useAppStore } from '../store/appStore.js';
import { formatCurrency, formatDate, CATEGORIES, CURRENCIES } from '../utils/formatters.js';
import AgeBadge from '../components/AgeBadge.jsx';
import CategoryIcon from '../components/CategoryIcon.jsx';
import FraudWarning from '../components/FraudWarning.jsx';
import Avatar from '../components/Avatar.jsx';

const SPLIT_TYPES = [
  { key: 'equal',      label: '⚖️ Equal' },
  { key: 'exact',      label: '✏️ Exact' },
  { key: 'percentage', label: '% Percentage' },
  { key: 'shares',     label: '🔢 Shares' },
  { key: 'payer_only', label: '💳 Payer Pays All' },
];

export default function Expenses() {
  const groups        = useAppStore((s) => s.groups);
  const expenses      = useAppStore((s) => s.expenses);
  const activeGroupId = useAppStore((s) => s.activeGroupId);
  const fetchExpenses = useAppStore((s) => s.fetchExpenses);
  const fetchGroups   = useAppStore((s) => s.fetchGroups);
  const addExpense    = useAppStore((s) => s.addExpense);
  const deleteExpense = useAppStore((s) => s.deleteExpense);
  const user          = useAppStore((s) => s.user);

  const [showAdd, setShowAdd]         = useState(false);
  const [fraudWarnings, setFraud]     = useState([]);
  const [filterGroup, setFilterGroup] = useState(activeGroupId || '');
  const [filterCat, setFilterCat]     = useState('');
  const [viewAttachment, setViewAtt]  = useState(null);

  // Form state
  const [form, setForm] = useState({
    description: '', amount: '', currency: 'USD', category: 'general',
    paidById: user?.id ?? '', splitType: 'equal', date: new Date().toISOString().slice(0,10),
    participants: [], customSplits: {},
  });
  const [attachment, setAttachment] = useState(null);
  const [saving, setSaving]         = useState(false);

  useEffect(() => { fetchGroups(); }, []);
  useEffect(() => {
    fetchExpenses(filterGroup ? { groupId: filterGroup } : {});
  }, [filterGroup]);

  const activeGroup = groups.find((g) => g.id === (filterGroup || activeGroupId));
  const members     = activeGroup?.members ?? [];

  // Auto-select all members when group changes
  useEffect(() => {
    if (members.length) {
      setForm((f) => ({ ...f, participants: members.map((m) => m.userId), paidById: user?.id ?? '' }));
    }
  }, [filterGroup, groups.length]);

  // Preview splits
  const previewSplits = useMemo(() => {
    if (!form.amount || !form.participants.length) return [];
    const amount = parseFloat(form.amount);
    if (!amount) return [];
    const { splitType, participants, customSplits } = form;

    if (splitType === 'equal') {
      const each = Math.floor(amount * 100 / participants.length) / 100;
      return participants.map((uid, i) => ({
        uid, amount: i === 0 ? Math.round((amount - each * (participants.length - 1)) * 100) / 100 : each,
      }));
    }
    if (splitType === 'exact') {
      return participants.map((uid) => ({ uid, amount: parseFloat(customSplits[uid] || 0) }));
    }
    if (splitType === 'percentage') {
      return participants.map((uid) => ({
        uid, amount: Math.round(((customSplits[uid] || 0) / 100) * amount * 100) / 100,
      }));
    }
    if (splitType === 'shares') {
      const total = participants.reduce((s, uid) => s + (customSplits[uid] || 1), 0);
      return participants.map((uid) => ({
        uid, amount: Math.round(((customSplits[uid] || 1) / total) * amount * 100) / 100,
      }));
    }
    return [];
  }, [form.amount, form.splitType, form.participants, form.customSplits]);

  function memberName(uid) {
    const m = members.find((m) => m.userId === uid);
    return m?.user?.name ?? uid;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.description || !form.amount || !form.paidById || !filterGroup) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('groupId', filterGroup);
      fd.append('description', form.description);
      fd.append('amount', form.amount);
      fd.append('currency', form.currency);
      fd.append('category', form.category);
      fd.append('paidById', form.paidById);
      fd.append('date', form.date);
      fd.append('splitType', form.splitType);
      fd.append('participants', JSON.stringify(form.participants));
      fd.append('customSplits', JSON.stringify(form.customSplits));
      if (attachment) fd.append('attachment', attachment);
      const result = await addExpense(fd);
      setFraud(result.fraudWarnings ?? []);
      setShowAdd(false);
      setForm({ description: '', amount: '', currency: 'USD', category: 'general', paidById: user?.id ?? '', splitType: 'equal', date: new Date().toISOString().slice(0,10), participants: members.map((m) => m.userId), customSplits: {} });
      setAttachment(null);
    } finally { setSaving(false); }
  }

  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

  return (
    <div style={{ padding: '32px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ fontSize: 24, fontWeight: 800, color: '#111827', margin: 0 }}>Expenses</h1>
        <button onClick={() => setShowAdd(true)} style={{
          background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8,
          padding: '9px 18px', fontSize: 14, fontWeight: 600, cursor: 'pointer',
        }}>+ Add Expense</button>
      </div>

      <FraudWarning warnings={fraudWarnings} />

      {/* Filters */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24 }}>
        <select value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, background: '#fff' }}>
          <option value="">All Groups</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
        </select>
        <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}
          style={{ padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, background: '#fff' }}>
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
      </div>

      {/* Expense list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {expenses.filter((e) => !filterCat || e.category === filterCat).map((e) => (
          <div key={e.id} style={{
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 12,
            padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14,
          }}>
            <CategoryIcon category={e.category} size={22} />
            <Avatar name={e.paidBy?.name ?? '?'} size={36} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 14, color: '#111827' }}>{e.description}</div>
              <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                Paid by {e.paidBy?.name} · {formatDate(e.date)}
                {e.group && <span style={{ marginLeft: 8 }}>{e.group.emoji} {e.group.name}</span>}
              </div>
            </div>
            <AgeBadge date={e.date} />
            <span style={{ fontSize: 12, color: '#6b7280', background: '#f3f4f6', padding: '2px 8px', borderRadius: 6 }}>
              {e.currency}
            </span>
            <div style={{ fontWeight: 700, fontSize: 16, color: '#111827', minWidth: 80, textAlign: 'right' }}>
              {formatCurrency(e.amount, e.currency)}
            </div>
            {e.attachment && (
              <button onClick={() => setViewAtt(`${API_URL}${e.attachment}`)}
                style={{ background: '#eff6ff', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12, color: '#2563eb', cursor: 'pointer' }}>
                📎 Receipt
              </button>
            )}
            <button onClick={() => deleteExpense(e.id, e.groupId)}
              style={{ background: '#fee2e2', border: 'none', borderRadius: 6, padding: '4px 10px', fontSize: 12, color: '#dc2626', cursor: 'pointer' }}>
              Delete
            </button>
          </div>
        ))}
        {expenses.length === 0 && (
          <div style={{ textAlign: 'center', padding: 60, color: '#9ca3af' }}>
            <div style={{ fontSize: 40, marginBottom: 10 }}>💳</div>
            <div>No expenses yet. Add one above!</div>
          </div>
        )}
      </div>

      {/* Attachment viewer */}
      {viewAttachment && (
        <div onClick={() => setViewAtt(null)} style={{ position: 'fixed', inset: 0, background: '#000c', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <img src={viewAttachment} alt="Receipt" style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 12 }} />
        </div>
      )}

      {/* Add expense modal */}
      {showAdd && (
        <div style={{ position: 'fixed', inset: 0, background: '#0009', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', overflowY: 'auto', padding: 20 }}>
          <form onSubmit={handleSubmit} style={{ background: '#fff', borderRadius: 16, padding: 32, width: 520, boxShadow: '0 20px 60px #0003', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2 style={{ margin: '0 0 20px', fontSize: 20, fontWeight: 700 }}>Add Expense</h2>

            {/* Group */}
            <label style={{ display: 'block', marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Group *</div>
              <select value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }}>
                <option value="">Select group…</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
              </select>
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Description *</div>
                <input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="e.g. Dinner at Mario's"
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }} />
              </label>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Amount *</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
                    style={{ padding: '10px 8px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 13, background: '#fff' }}>
                    {Object.entries(CURRENCIES).map(([k, v]) => <option key={k} value={k}>{k}</option>)}
                  </select>
                  <input type="number" min="0.01" step="0.01" value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    placeholder="0.00"
                    style={{ flex: 1, padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }} />
                </div>
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Category</div>
                <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }}>
                  {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
              </label>
              <label>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Date</div>
                <input type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' }} />
              </label>
            </div>

            {/* Paid by */}
            <label style={{ display: 'block', marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Paid by *</div>
              <select value={form.paidById} onChange={(e) => setForm((f) => ({ ...f, paidById: e.target.value }))}
                style={{ width: '100%', padding: '10px 12px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14 }}>
                <option value="">Select payer…</option>
                {members.map((m) => <option key={m.userId} value={m.userId}>{m.user?.name}</option>)}
              </select>
            </label>

            {/* Split type */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: '#374151' }}>Split Type</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {SPLIT_TYPES.map((t) => (
                  <button key={t.key} type="button" onClick={() => setForm((f) => ({ ...f, splitType: t.key }))}
                    style={{
                      padding: '6px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                      border: form.splitType === t.key ? '2px solid #2563eb' : '2px solid #e5e7eb',
                      background: form.splitType === t.key ? '#eff6ff' : '#fff',
                      color: form.splitType === t.key ? '#2563eb' : '#374151',
                    }}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Participants */}
            {members.length > 0 && form.splitType !== 'payer_only' && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: '#374151' }}>Participants & Split</div>
                {members.map((m) => {
                  const checked = form.participants.includes(m.userId);
                  return (
                    <div key={m.userId} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                      <input type="checkbox" checked={checked}
                        onChange={(e) => setForm((f) => ({
                          ...f,
                          participants: e.target.checked
                            ? [...f.participants, m.userId]
                            : f.participants.filter((id) => id !== m.userId),
                        }))}
                      />
                      <span style={{ flex: 1, fontSize: 13 }}>{m.user?.name}</span>
                      {checked && form.splitType !== 'equal' && (
                        <input type="number" min="0" step="0.01"
                          placeholder={form.splitType === 'shares' ? 'Shares' : form.splitType === 'percentage' ? '%' : 'Amount'}
                          value={form.customSplits[m.userId] ?? ''}
                          onChange={(e) => setForm((f) => ({ ...f, customSplits: { ...f.customSplits, [m.userId]: parseFloat(e.target.value) || 0 } }))}
                          style={{ width: 80, padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13 }}
                        />
                      )}
                      {checked && previewSplits.find((s) => s.uid === m.userId) && (
                        <span style={{ fontSize: 12, color: '#6b7280', minWidth: 60, textAlign: 'right' }}>
                          = {formatCurrency(previewSplits.find((s) => s.uid === m.userId)?.amount ?? 0, form.currency)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Receipt */}
            <label style={{ display: 'block', marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>Receipt (optional)</div>
              <input type="file" accept="image/*,application/pdf"
                onChange={(e) => setAttachment(e.target.files[0])}
                style={{ fontSize: 13 }} />
            </label>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" onClick={() => setShowAdd(false)}
                style={{ flex: 1, padding: 12, border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', cursor: 'pointer', fontWeight: 600 }}>
                Cancel
              </button>
              <button type="submit" disabled={saving}
                style={{ flex: 1, padding: 12, background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>
                {saving ? 'Saving…' : 'Add Expense'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
