import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/client.js';

// The API client's response interceptor already returns response.data,
// so we call the data directly (no destructuring needed).

export const useAppStore = create(
  persist(
    (set, get) => ({
      // ── Auth ──────────────────────────────────────────────────────────────
      user: null,
      token: null,
      setAuth: (user, token) => {
        localStorage.setItem('fairshare_token', token);
        set({ user, token });
      },
      logout: () => {
        localStorage.removeItem('fairshare_token');
        set({ user: null, token: null, groups: [], expenses: [] });
      },

      // ── Groups ────────────────────────────────────────────────────────────
      groups: [],
      activeGroupId: null,
      setActiveGroup: (id) => set({ activeGroupId: id }),

      fetchGroups: async () => {
        try {
          const data = await api.get('/groups');
          set({ groups: Array.isArray(data) ? data : [] });
        } catch (err) {
          console.error('fetchGroups', err.message);
        }
      },

      addGroup: async (payload) => {
        const data = await api.post('/groups', payload);
        set((s) => ({ groups: [...s.groups, data] }));
        return data;
      },

      addMember: async (groupId, email) => {
        await api.post(`/groups/${groupId}/members`, { email });
        get().fetchGroups();
      },

      // ── Expenses ──────────────────────────────────────────────────────────
      expenses: [],
      fetchExpenses: async (params = {}) => {
        try {
          const data = await api.get('/expenses', { params });
          set({ expenses: Array.isArray(data) ? data : [] });
        } catch (err) {
          console.error('fetchExpenses', err.message);
        }
      },

      addExpense: async (formData) => {
        const data = await api.post('/expenses', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const expense = data.expense ?? data;
        set((s) => ({ expenses: [expense, ...s.expenses] }));
        return data;
      },

      deleteExpense: async (id) => {
        await api.delete(`/expenses/${id}`);
        set((s) => ({ expenses: s.expenses.filter((e) => e.id !== id) }));
      },

      updateExpense: async (id, formData) => {
        const data = await api.put(`/expenses/${id}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        set((s) => ({ expenses: s.expenses.map((e) => (e.id === id ? data : e)) }));
        return data;
      },

      // ── Balances ──────────────────────────────────────────────────────────
      balances: {},
      fetchBalance: async (groupId) => {
        try {
          const data = await api.get(`/groups/${groupId}`);
          const balance = data.balance;
          set((s) => ({ balances: { ...s.balances, [groupId]: balance } }));
          return balance;
        } catch (err) {
          console.error('fetchBalance', err.message);
        }
      },

      // ── Settlements ───────────────────────────────────────────────────────
      settlements: {},
      fetchSettlements: async (groupId, mode = 'optimal') => {
        try {
          const data = await api.get('/settlements', { params: { groupId, mode } });
          set((s) => ({ settlements: { ...s.settlements, [groupId]: data } }));
          return data;
        } catch (err) {
          console.error('fetchSettlements', err.message);
        }
      },

      markSettled: async (payload) => {
        const data = await api.post('/settlements/new/settle', payload);
        return data;
      },

      // ── UI ────────────────────────────────────────────────────────────────
      socketConnected: false,
      setSocketConnected: (v) => set({ socketConnected: v }),

      notifications: [],
      addNotification: (msg, type = 'info') =>
        set((s) => ({
          notifications: [...s.notifications, { id: Date.now(), msg, type }],
        })),
      removeNotification: (id) =>
        set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),
    }),
    {
      name: 'fairshare-store',
      partialState: (state) => ({ user: state.user, token: state.token }),
    }
  )
);
