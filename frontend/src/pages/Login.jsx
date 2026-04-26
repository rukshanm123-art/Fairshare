import React, { useState } from 'react';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import api from '../api/client.js';
import { useAppStore } from '../store/appStore.js';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// ── Google button wrapper ─────────────────────────────────────────────────────
function GoogleSignInButton({ onSuccess, onError }) {
  if (!GOOGLE_CLIENT_ID) {
    return (
      <div style={{ textAlign: 'center', fontSize: 12, color: '#9ca3af', padding: '8px 0' }}>
        Google Sign-In not configured
      </div>
    );
  }
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <GoogleLogin
        onSuccess={onSuccess}
        onError={onError}
        useOneTap={false}
        theme="outline"
        size="large"
        width="100%"
        text="continue_with"
        shape="rectangular"
      />
    </GoogleOAuthProvider>
  );
}

// ── Main Login component ──────────────────────────────────────────────────────
export default function Login() {
  const setAuth = useAppStore((s) => s.setAuth);

  const [mode, setMode]       = useState('login'); // login | register | forgot | reset_sent
  const [form, setForm]       = useState({ name: '', email: '', password: '' });
  const [error, setError]     = useState('');
  const [info, setInfo]       = useState('');
  const [loading, setLoading] = useState(false);

  function field(key) {
    return (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  }

  // ── Email/password submit ─────────────────────────────────────────────────
  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        await api.post('/auth/forgot-password', { email: form.email });
        setMode('reset_sent');
        return;
      }

      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const data = await api.post(endpoint, form);
      setAuth(data.user, data.token);
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  // ── Google sign-in ────────────────────────────────────────────────────────
  async function handleGoogleSuccess(credentialResponse) {
    setError(''); setLoading(true);
    try {
      const data = await api.post('/auth/google', { idToken: credentialResponse.credential });
      setAuth(data.user, data.token);
    } catch (err) {
      setError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  // ── Titles per mode ───────────────────────────────────────────────────────
  const titles = {
    login:      { heading: 'Sign in to your account', sub: '' },
    register:   { heading: 'Create your account',     sub: '' },
    forgot:     { heading: 'Reset your password',     sub: 'Enter your email and we\'ll send a reset link.' },
    reset_sent: { heading: 'Check your email 📬',     sub: '' },
  };
  const { heading, sub } = titles[mode] || titles.login;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }}>
      <div style={{
        background: '#fff', borderRadius: 18, padding: '40px 44px',
        width: 380, boxShadow: '0 24px 80px #0004',
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{ fontSize: 40 }}>💰</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: '#111827', marginTop: 8 }}>Fairshare</div>
          <div style={{ fontSize: 14, color: '#6b7280', marginTop: 4 }}>{heading}</div>
          {sub && <div style={{ fontSize: 13, color: '#9ca3af', marginTop: 4 }}>{sub}</div>}
        </div>

        {/* ── Reset sent confirmation ── */}
        {mode === 'reset_sent' && (
          <div>
            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '16px 18px', marginBottom: 20, fontSize: 14, color: '#15803d' }}>
              If <strong>{form.email}</strong> is registered, a reset link has been sent. Check your inbox (and spam folder).
            </div>
            <button onClick={() => { setMode('login'); setError(''); setInfo(''); }}
              style={{ width: '100%', padding: 12, background: '#2563eb', color: '#fff', border: 'none', borderRadius: 9, fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
              Back to Sign In
            </button>
          </div>
        )}

        {/* ── Login / Register / Forgot form ── */}
        {mode !== 'reset_sent' && (
          <>
            {/* Google button — only on login and register */}
            {(mode === 'login' || mode === 'register') && (
              <>
                <GoogleSignInButton
                  onSuccess={handleGoogleSuccess}
                  onError={() => setError('Google sign-in failed — try again')}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '20px 0' }}>
                  <div style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
                  <span style={{ fontSize: 13, color: '#9ca3af' }}>or</span>
                  <div style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit}>
              {/* Name — register only */}
              {mode === 'register' && (
                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>Name</label>
                  <input value={form.name} onChange={field('name')} placeholder="Your full name"
                    required style={inputStyle} />
                </div>
              )}

              {/* Email */}
              <div style={{ marginBottom: 14 }}>
                <label style={labelStyle}>Email</label>
                <input type="email" value={form.email} onChange={field('email')}
                  placeholder="you@example.com" required style={inputStyle} />
              </div>

              {/* Password — not on forgot */}
              {mode !== 'forgot' && (
                <div style={{ marginBottom: 6 }}>
                  <label style={labelStyle}>Password</label>
                  <input type="password" value={form.password} onChange={field('password')}
                    placeholder="••••••••" required minLength={6} style={inputStyle} />
                </div>
              )}

              {/* Forgot password link */}
              {mode === 'login' && (
                <div style={{ textAlign: 'right', marginBottom: 18 }}>
                  <button type="button" onClick={() => { setMode('forgot'); setError(''); }}
                    style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: 13, cursor: 'pointer' }}>
                    Forgot password?
                  </button>
                </div>
              )}
              {mode !== 'login' && <div style={{ marginBottom: 18 }} />}

              {/* Error / info */}
              {error && (
                <div style={{ background: '#fee2e2', color: '#dc2626', padding: '10px 14px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
                  {error}
                </div>
              )}

              {/* Submit */}
              <button type="submit" disabled={loading} style={{
                width: '100%', padding: 13, background: '#2563eb', color: '#fff',
                border: 'none', borderRadius: 9, fontWeight: 700, fontSize: 15, cursor: 'pointer',
                opacity: loading ? 0.7 : 1,
              }}>
                {loading ? '…' : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Send Reset Link'}
              </button>
            </form>

            {/* Mode switcher */}
            <div style={{ textAlign: 'center', marginTop: 20, fontSize: 14, color: '#6b7280' }}>
              {mode === 'login' && <>
                Don't have an account?{' '}
                <Switcher onClick={() => { setMode('register'); setError(''); }}>Sign up</Switcher>
              </>}
              {mode === 'register' && <>
                Already have an account?{' '}
                <Switcher onClick={() => { setMode('login'); setError(''); }}>Sign in</Switcher>
              </>}
              {mode === 'forgot' && <>
                Remembered it?{' '}
                <Switcher onClick={() => { setMode('login'); setError(''); }}>Sign in</Switcher>
              </>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Tiny helpers ──────────────────────────────────────────────────────────────
const labelStyle = { display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' };
const inputStyle  = { width: '100%', padding: '11px 14px', border: '1px solid #d1d5db', borderRadius: 8, fontSize: 14, boxSizing: 'border-box' };

function Switcher({ onClick, children }) {
  return (
    <button onClick={onClick} style={{ color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
      {children}
    </button>
  );
}
