import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor — attach auth token if present
client.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('fairshare_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — normalise errors
client.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      'An unexpected error occurred';
    const status = error.response?.status;

    if (status === 401) {
      localStorage.removeItem('fairshare_token');
    }

    return Promise.reject({ message, status, raw: error });
  }
);

// ── Groups API ──────────────────────────────────────────────────────────────

export const groupsApi = {
  list: () => client.get('/groups'),
  get: (id) => client.get(`/groups/${id}`),
  create: (data) => client.post('/groups', data),
  update: (id, data) => client.put(`/groups/${id}`, data),
  delete: (id) => client.delete(`/groups/${id}`),
  addMember: (id, name) => client.post(`/groups/${id}/members`, { name }),
  removeMember: (id, name) => client.delete(`/groups/${id}/members/${name}`),
  getBalances: (id) => client.get(`/groups/${id}/balances`),
};

// ── Expenses API ────────────────────────────────────────────────────────────

export const expensesApi = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    if (filters.groupId) params.set('groupId', filters.groupId);
    if (filters.category) params.set('category', filters.category);
    if (filters.paidBy) params.set('paidBy', filters.paidBy);
    if (filters.search) params.set('search', filters.search);
    if (filters.limit) params.set('limit', filters.limit);
    if (filters.offset) params.set('offset', filters.offset);
    return client.get(`/expenses?${params.toString()}`);
  },
  get: (id) => client.get(`/expenses/${id}`),
  create: (data) => client.post('/expenses', data),
  update: (id, data) => client.put(`/expenses/${id}`, data),
  delete: (id) => client.delete(`/expenses/${id}`),
};

// ── Settlements API ─────────────────────────────────────────────────────────

export const settlementsApi = {
  list: (mode = 'optimal') => client.get(`/settlements?mode=${mode}`),
  mark: (key) => client.post('/settlements/mark', { key }),
  unmark: (key) => client.post('/settlements/unmark', { key }),
  getSuggestions: () => client.get('/settlements/suggestions'),
  getTimeline: () => client.get('/settlements/timeline'),
};

// ── Analytics API ───────────────────────────────────────────────────────────

export const analyticsApi = {
  summary: () => client.get('/analytics/summary'),
  monthly: (months = 6) => client.get(`/analytics/monthly?months=${months}`),
  categories: () => client.get('/analytics/categories'),
  persons: () => client.get('/analytics/persons'),
  predictions: () => client.get('/analytics/predictions'),
};

export default client;
