import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, ChevronDown, Info } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { Avatar, Logo } from './ui.jsx';

export default function AppShell() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/app"><Logo /></Link>
          <div className="user-menu" ref={ref}>
            <button className="user-btn" onClick={() => setOpen((o) => !o)}>
              <Avatar name={user.name} id={user.id} size={32} />
              <span className="user-name">{user.name}</span>
              <ChevronDown size={16} />
            </button>
            {open && (
              <div className="menu">
                <div className="menu-head"><strong>{user.name}</strong><span className="subtle">{user.email}</span></div>
                <Link to="/" className="menu-item" onClick={() => setOpen(false)}><Info size={16} /> About Evenly</Link>
                <button className="menu-item" onClick={() => { logout(); navigate('/'); }}><LogOut size={16} /> Log out</button>
              </div>
            )}
          </div>
        </div>
      </header>
      {user.isDemo && (
        <div className="demo-banner">
          You’re exploring a demo sandbox. Data resets after 24 hours. <Link to="/signup" onClick={logout}>Create a real account →</Link>
        </div>
      )}
      <main className="app-main"><Outlet /></main>
    </div>
  );
}
