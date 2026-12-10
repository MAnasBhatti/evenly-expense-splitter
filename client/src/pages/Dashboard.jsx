import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowUpRight, ArrowDownLeft, Users, ChevronRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { money, relativeDate } from '../lib/format.js';
import { AvatarStack, Money, Skeleton } from '../components/ui.jsx';
import CreateGroupModal from '../components/CreateGroupModal.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    api('/groups').then(setData).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const first = user.name.startsWith('You') ? 'there' : user.name.split(' ')[0];

  return (
    <div className="container dash">
      <section className="dash-head">
        <div>
          <span className="eyebrow">{greet}, {first}</span>
          <h1 className="display dash-title">
            {!data ? 'Your balances' : data.totals.net === 0 ? <>You’re <em>all square.</em></>
              : data.totals.net > 0 ? <>You’re owed <em className="pos">{money(data.totals.net)}</em></>
                : <>You owe <em className="neg">{money(-data.totals.net)}</em></>}
          </h1>
        </div>
        <button className="btn btn-primary btn-lg" onClick={() => setCreating(true)}><Plus size={18} /> New group</button>
      </section>

      <section className="stat-row">
        <div className="stat">
          <span className="stat-icon pos-bg"><ArrowDownLeft size={18} /></span>
          <div><span className="subtle">You are owed</span>{data ? <Money value={data.totals.owed} className="stat-v pos" /> : <Skeleton h={28} w={120} />}</div>
        </div>
        <div className="stat">
          <span className="stat-icon neg-bg"><ArrowUpRight size={18} /></span>
          <div><span className="subtle">You owe</span>{data ? <Money value={data.totals.owe} className="stat-v neg" /> : <Skeleton h={28} w={120} />}</div>
        </div>
        <div className="stat">
          <span className="stat-icon"><Users size={18} /></span>
          <div><span className="subtle">Active groups</span>{data ? <span className="stat-v mono">{data.groups.length}</span> : <Skeleton h={28} w={40} />}</div>
        </div>
      </section>

      {error && <p className="error-text">{error}</p>}

      <section>
        <div className="list-head"><h2>Your groups</h2></div>
        {!data ? (
          <div className="group-grid">{[0, 1, 2].map((i) => <div className="group-card" key={i}><Skeleton h={48} w={48} r={14} /><Skeleton h={22} w="60%" /><Skeleton h={16} w="40%" /></div>)}</div>
        ) : data.groups.length === 0 ? (
          <div className="empty">
            <div className="empty-art">🧾</div>
            <h3 className="display">No groups yet</h3>
            <p className="muted">Create a group for your flat, a trip or your hostel mess, then invite friends with a link.</p>
            <button className="btn btn-dark" onClick={() => setCreating(true)}><Plus size={16} /> Create your first group</button>
          </div>
        ) : (
          <div className="group-grid">
            {data.groups.map((g) => (
              <Link to={`/app/groups/${g.id}`} className="group-card" key={g.id}>
                <div className="gc-top">
                  <span className="gc-emoji">{g.emoji}</span>
                  <ChevronRight size={18} className="gc-arrow" />
                </div>
                <h3>{g.name}</h3>
                <span className="subtle gc-meta">{g.member_count} members · {g.expense_count} expenses · {relativeDate(g.last_activity)}</span>
                <div className="gc-foot">
                  <AvatarStack people={g.members} max={4} size={28} />
                  <div className="gc-net">
                    <span className="subtle tiny">{g.my_net === 0 ? 'settled up' : g.my_net > 0 ? 'you are owed' : 'you owe'}</span>
                    <Money value={g.my_net} currency={g.currency} abs className={g.my_net > 0 ? 'pos' : g.my_net < 0 ? 'neg' : 'subtle'} />
                  </div>
                </div>
              </Link>
            ))}
            <button className="group-card group-card-new" onClick={() => setCreating(true)}>
              <Plus size={22} /> <span>New group</span>
            </button>
          </div>
        )}
      </section>

      {creating && <CreateGroupModal onClose={() => setCreating(false)} />}
    </div>
  );
}
