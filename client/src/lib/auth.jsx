import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokenStore.get()));

  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onLogout = () => setUser(null);
    window.addEventListener('evenly:logout', onLogout);
    return () => window.removeEventListener('evenly:logout', onLogout);
  }, []);

  const finish = useCallback((d) => { tokenStore.set(d.token); setUser(d.user); return d.user; }, []);
  const value = useMemo(() => ({
    user,
    loading,
    login: (email, password) => api('/auth/login', { method: 'POST', body: { email, password } }).then(finish),
    register: (name, email, password) => api('/auth/register', { method: 'POST', body: { name, email, password } }).then(finish),
    demo: () => api('/auth/demo', { method: 'POST' }).then(finish),
    logout: () => { tokenStore.clear(); setUser(null); },
  }), [user, loading, finish]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
