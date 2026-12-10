import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { Logo } from '../components/ui.jsx';

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const { user, login, register, demo } = useAuth();
  const [params] = useSearchParams();
  const next = params.get('next') || '/app';
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={next} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
      navigate(next, { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const tryDemo = async () => {
    setBusy(true); setError('');
    try { await demo(); navigate('/app'); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <div className="auth-form-side">
        <Link to="/" className="auth-logo"><Logo /></Link>
        <form className="auth-form" onSubmit={submit}>
          <h1 className="display">{isLogin ? <>Welcome <em>back.</em></> : <>Start splitting <em>fairly.</em></>}</h1>
          <p className="muted">{isLogin ? 'Log in to see who owes whom.' : 'Create your free account. It takes about 20 seconds.'}</p>

          {!isLogin && (
            <label className="field"><span className="label">Your name</span>
              <input className="input" value={form.name} onChange={set('name')} placeholder="Ali Raza" autoComplete="name" required minLength={2} />
            </label>
          )}
          <label className="field"><span className="label">Email</span>
            <input className="input" type="email" value={form.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" required />
          </label>
          <label className="field"><span className="label">Password</span>
            <input className="input" type="password" value={form.password} onChange={set('password')} placeholder={isLogin ? '••••••••' : 'At least 8 characters'} autoComplete={isLogin ? 'current-password' : 'new-password'} required minLength={isLogin ? 1 : 8} />
          </label>
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="btn btn-dark btn-lg" disabled={busy}>
            {busy ? <span className="spinner" /> : <>{isLogin ? 'Log in' : 'Create account'} <ArrowRight size={18} /></>}
          </button>
          <div className="auth-or"><span>or</span></div>
          <button type="button" className="btn btn-ghost btn-lg" onClick={tryDemo} disabled={busy}><Sparkles size={17} /> Explore a demo account</button>
          <p className="auth-switch muted">
            {isLogin ? <>New to Evenly? <Link to={`/signup${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></>
              : <>Already have an account? <Link to={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`}>Log in</Link></>}
          </p>
        </form>
      </div>
      <aside className="auth-art">
        <div className="auth-art-photo" style={{ backgroundImage: 'url(/images/roommates.png)' }} />
        <blockquote>
          <span className="display">“Who paid for the gas cylinder?”</span>
          <p>Nobody needs to ask anymore. Evenly remembers every rupee so your group chat doesn’t have to.</p>
        </blockquote>
      </aside>
    </div>
  );
}
