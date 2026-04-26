import { useState, useCallback } from 'react';
import api from '../api/client.js';

/**
 * Generic hook for one-off API calls with loading / error state.
 *
 * Usage:
 *   const { call, loading, error, data } = useApi();
 *   await call(() => api.get('/groups'));
 */
export function useApi() {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const [data,    setData]    = useState(null);

  const call = useCallback(async (apiFn) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFn();
      setData(res.data);
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Unknown error';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { call, loading, error, data };
}

export { api };
