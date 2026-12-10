import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Logo } from '../components/ui.jsx';

export default function JoinPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/groups/invite/${code}`).then((d) => {
      if (d.group.already_member) navigate(`/app/groups/${d.group.id}`, { replace: true });
      else setGroup(d.group);
    }).catch((e) => setError(e.message));
  }, [code, navigate]);

  const join = async () => {
    setBusy(true);
    try { const { groupId } = await api(`/groups/join/${code}`, { method: 'POST' }); navigate(`/app/groups/${groupId}`, { replace: true }); }
    catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <div className="join">
      <Link to="/"><Logo /></Link>
      <div className="join-card">
        {error ? (
          <><div className="empty-art">🔗</div><h1 className="display">Link not working</h1><p className="muted">{error}</p><Link className="btn btn-dark" to="/app">Go to dashboard</Link></>
        ) : !group ? <span className="spinner" /> : (
          <>
            <span className="join-emoji">{group.emoji}</span>
            <span className="eyebrow">You’ve been invited</span>
            <h1 className="display">Join {group.name}</h1>
            <p className="muted">{group.member_count} {group.member_count === 1 ? 'person is' : 'people are'} already splitting expenses here.</p>
            <button className="btn btn-primary btn-lg" onClick={join} disabled={busy}>{busy ? <span className="spinner" /> : 'Join group'}</button>
            <Link to="/app" className="btn btn-text">Not now</Link>
          </>
        )}
      </div>
    </div>
  );
}
