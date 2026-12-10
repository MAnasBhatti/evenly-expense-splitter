import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, UserPlus, HandCoins, MoreHorizontal, ArrowRight, Trash2, LogOut, Undo2, Check } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { firstName, money, relativeDate, shortDate } from '../lib/format.js';
import { Avatar, AvatarStack, CategoryIcon, Money, Skeleton } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import ExpenseModal from '../components/ExpenseModal.jsx';
import SettleModal from '../components/SettleModal.jsx';
import InviteModal from '../components/InviteModal.jsx';

export default function GroupPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [group, setGroup] = useState(null);
  const [members, setMembers] = useState([]);
  const [myRole, setMyRole] = useState('member');
  const [expenses, setExpenses] = useState(null);
  const [balances, setBalances] = useState(null);
  const [activity, setActivity] = useState(null);
  const [tab, setTab] = useState('expenses');
  const [error, setError] = useState('');
  const [modal, setModal] = useState(params.get('invite') ? { type: 'invite' } : null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [g, e, b, a] = await Promise.all([
        api(`/groups/${groupId}`), api(`/groups/${groupId}/expenses`),
        api(`/groups/${groupId}/balances`), api(`/groups/${groupId}/activity`),
      ]);
      setGroup(g.group); setMembers(g.members); setMyRole(g.myRole);
      setExpenses(e.expenses); setBalances(b); setActivity(a.activity);
    } catch (err) { setError(err.message); }
  }, [groupId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const closeModal = () => { setModal(null); if (params.get('invite')) setParams({}, { replace: true }); };
  const afterChange = (msg) => { closeModal(); if (msg) toast(msg); load(); };

  const me = balances?.members.find((m) => m.userId === user.id);
  const cur = group?.currency || 'PKR';
  const myDebts = balances?.simplified.filter((t) => t.from === user.id) || [];
  const myCredits = balances?.simplified.filter((t) => t.to === user.id) || [];

  const byMonth = useMemo(() => {
    const out = [];
    for (const e of expenses || []) {
      const key = new Date(`${e.expense_date}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
      if (!out.length || out[out.length - 1].key !== key) out.push({ key, items: [] });
      out[out.length - 1].items.push(e);
    }
    return out;
  }, [expenses]);
  const totalSpent = (expenses || []).reduce((s, e) => s + e.amount_minor, 0);

  const leave = async () => {
    setMenuOpen(false);
    if (!window.confirm('Leave this group? You can only leave once your balance is settled.')) return;
    try { await api(`/groups/${groupId}/members/${user.id}`, { method: 'DELETE' }); toast('You left the group'); navigate('/app'); }
    catch (err) { toast(err.message, 'error'); }
  };
  const remove = async () => {
    setMenuOpen(false);
    if (!window.confirm(`Delete “${group.name}” for everyone? All expenses and payments will be removed. This can’t be undone.`)) return;
    try { await api(`/groups/${groupId}`, { method: 'DELETE' }); toast('Group deleted'); navigate('/app'); }
    catch (err) { toast(err.message, 'error'); }
  };
  const undoPayment = async (id) => {
    if (!window.confirm('Remove this payment? Balances will go back to how they were before it.')) return;
    try { await api(`/groups/${groupId}/settlements/${id}`, { method: 'DELETE' }); afterChange('Payment removed'); }
    catch (err) { toast(err.message, 'error'); }
  };

  if (error) {
    return (
      <div className="container dash">
        <div className="empty"><div className="empty-art">🔒</div><h3 className="display">Can’t open this group</h3><p className="muted">{error}</p><Link className="btn btn-dark" to="/app">Back to dashboard</Link></div>
      </div>
    );
  }

  return (
    <div className="container group-page">
      <Link to="/app" className="back-link"><ArrowLeft size={16} /> All groups</Link>

      <section className="group-hero">
        <div className="gh-left">
          <span className="gh-emoji">{group?.emoji || '·'}</span>
          <div>
            <h1 className="display gh-title">{group ? group.name : <Skeleton h={44} w={280} />}</h1>
            <div className="gh-meta">
              <AvatarStack people={members} max={5} size={26} />
              <span className="subtle">{members.length} members · <span className="money">{money(totalSpent, cur)}</span> spent</span>
            </div>
          </div>
        </div>
        <div className="gh-actions">
          <button className="btn btn-ghost" onClick={() => setModal({ type: 'invite' })}><UserPlus size={17} /> Invite</button>
          <button className="btn btn-ghost" onClick={() => setModal({ type: 'settle' })} disabled={!balances}><HandCoins size={17} /> Settle up</button>
          <button className="btn btn-primary" onClick={() => setModal({ type: 'expense' })} disabled={!group}><Plus size={18} /> Add expense</button>
          <div className="menu-wrap" ref={menuRef}>
            <button className="icon-btn" onClick={() => setMenuOpen((o) => !o)} aria-label="More"><MoreHorizontal size={18} /></button>
            {menuOpen && (
              <div className="menu menu-right">
                <button className="menu-item" onClick={leave}><LogOut size={16} /> Leave group</button>
                {myRole === 'admin' && <button className="menu-item danger" onClick={remove}><Trash2 size={16} /> Delete group</button>}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="group-layout">
        <div className="group-main">
          <div className="tabs" role="tablist">
            {[['expenses', 'Expenses'], ['activity', 'Activity'], ['members', 'Members']].map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>

          {tab === 'expenses' && (
            !expenses ? <div className="exp-list">{[0, 1, 2, 3].map((i) => <div className="exp-row" key={i}><Skeleton h={44} w={44} r={12} /><Skeleton h={18} w="50%" /></div>)}</div>
              : expenses.length === 0 ? (
                <div className="empty small">
                  <div className="empty-art">🧾</div>
                  <h3 className="display">No expenses yet</h3>
                  <p className="muted">Add the first one: rent, groceries, a dinner. Evenly does the maths.</p>
                  <button className="btn btn-dark" onClick={() => setModal({ type: 'expense' })}><Plus size={16} /> Add an expense</button>
                </div>
              ) : byMonth.map((m) => (
                <div key={m.key} className="month">
                  <h4 className="month-label">{m.key}</h4>
                  <div className="exp-list">
                    {m.items.map((e) => {
                      const mine = e.splits?.find((s) => s.userId === user.id)?.share || 0;
                      const iPaid = e.paid_by === user.id;
                      const lent = iPaid ? e.amount_minor - mine : 0;
                      const d = shortDate(e.expense_date);
                      return (
                        <button className="exp-row" key={e.id} onClick={() => setModal({ type: 'expense', expense: e })}>
                          <span className="exp-date"><span className="mono">{d.month}</span><strong>{d.day}</strong></span>
                          <CategoryIcon category={e.category} />
                          <span className="exp-main">
                            <strong>{e.description}</strong>
                            <span className="subtle">{iPaid ? 'You' : firstName(e.paid_by_name)} paid <span className="money">{money(e.amount_minor, cur)}</span> · {e.split_type === 'equal' ? `split ${e.splits.length} ways` : `${e.split_type} split`}</span>
                          </span>
                          <span className="exp-me">
                            {iPaid && lent > 0 ? <><span className="subtle tiny">you lent</span><Money value={lent} currency={cur} className="pos" /></>
                              : !iPaid && mine > 0 ? <><span className="subtle tiny">you borrowed</span><Money value={mine} currency={cur} className="neg" /></>
                                : <span className="subtle tiny">not involved</span>}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
          )}

          {tab === 'activity' && (
            <ul className="activity">
              {(activity || []).length === 0 && <li className="subtle">Nothing here yet.</li>}
              {(activity || []).map((a) => (
                <li key={`${a.kind}-${a.id}`} className={`act act-${a.kind}`}>
                  <Avatar name={a.actor_name} id={a.actor_id} size={36} />
                  <div className="act-body">
                    {a.kind === 'expense' ? (
                      <span><strong>{a.actor_id === user.id ? 'You' : firstName(a.actor_name)}</strong> added <strong>{a.title}</strong></span>
                    ) : (
                      <span><strong>{a.actor_id === user.id ? 'You' : firstName(a.actor_name)}</strong> paid <strong>{a.to_id === user.id ? 'you' : firstName(a.to_name)}</strong>{a.title !== 'Payment' && <span className="subtle"> · “{a.title}”</span>}</span>
                    )}
                    <span className="subtle tiny">{relativeDate(a.created_at)}</span>
                  </div>
                  <Money value={a.amount_minor} currency={cur} className={a.kind === 'payment' ? 'pos' : ''} />
                  {a.kind === 'payment' && <button className="icon-btn sm" title="Undo payment" onClick={() => undoPayment(a.id)}><Undo2 size={14} /></button>}
                </li>
              ))}
            </ul>
          )}

          {tab === 'members' && (
            <div className="members">
              {(balances?.members || []).map((m) => {
                const info = members.find((x) => x.id === m.userId);
                return (
                  <div className="member" key={m.userId}>
                    <Avatar name={m.name} id={m.userId} size={44} />
                    <div className="member-main">
                      <strong>{m.name}{m.userId === user.id && ' (you)'}</strong>
                      <span className="subtle">{info?.role === 'admin' ? 'Admin · ' : ''}paid <span className="money">{money(m.totalPaid, cur)}</span> · share <span className="money">{money(m.totalShare, cur)}</span></span>
                    </div>
                    <Money value={m.net} currency={cur} sign className={m.net > 0 ? 'pos' : m.net < 0 ? 'neg' : 'subtle'} />
                  </div>
                );
              })}
              <button className="btn btn-ghost" onClick={() => setModal({ type: 'invite' })}><UserPlus size={16} /> Invite someone</button>
            </div>
          )}
        </div>

        <aside className="group-side">
          <div className={`position ${!me ? '' : me.net > 0 ? 'position-pos' : me.net < 0 ? 'position-neg' : ''}`}>
            <span className="eyebrow eyebrow-light">Your position</span>
            {!me ? <Skeleton h={48} w={180} /> : (
              <>
                <span className="position-v money">{me.net === 0 ? 'All settled' : money(me.net, cur, { abs: true })}</span>
                <span className="position-l">{me.net > 0 ? 'The group owes you' : me.net < 0 ? 'You owe the group' : 'Nobody owes anybody. Nice.'}</span>
              </>
            )}
            {myDebts.map((t) => (
              <div className="position-row" key={`${t.from}-${t.to}`}>
                <span>Pay <strong>{firstName(t.toName)}</strong> <span className="money">{money(t.amount, cur)}</span></span>
                <button className="btn btn-primary btn-sm" onClick={() => setModal({ type: 'settle', preset: t })}>Settle up</button>
              </div>
            ))}
            {myCredits.map((t) => (
              <div className="position-row" key={`${t.from}-${t.to}`}>
                <span><strong>{firstName(t.fromName)}</strong> owes you <span className="money">{money(t.amount, cur)}</span></span>
                <button className="btn btn-ghost-light btn-sm" onClick={() => setModal({ type: 'settle', preset: t })}>Record</button>
              </div>
            ))}
          </div>

          <div className="side-card">
            <div className="side-head">
              <h3>Suggested payments</h3>
              <span className="chip">{balances?.simplified.length ?? '–'} total</span>
            </div>
            <p className="subtle tiny">The fewest transfers that settle everyone in the group.</p>
            {balances && balances.simplified.length === 0 && (
              <div className="all-clear"><Check size={18} /> Everyone is settled up</div>
            )}
            <ul className="suggest">
              {(balances?.simplified || []).map((t) => (
                <li key={`${t.from}-${t.to}`}>
                  <Avatar name={t.fromName} id={t.from} size={30} />
                  <ArrowRight size={14} className="subtle" />
                  <Avatar name={t.toName} id={t.to} size={30} />
                  <span className="suggest-txt"><strong>{t.from === user.id ? 'You' : firstName(t.fromName)}</strong> → {t.to === user.id ? 'you' : firstName(t.toName)}</span>
                  <Money value={t.amount} currency={cur} />
                </li>
              ))}
            </ul>
          </div>

          <div className="side-card">
            <div className="side-head"><h3>Balances</h3></div>
            <div className="bal-bars">
              {(() => {
                const max = Math.max(1, ...(balances?.members || []).map((m) => Math.abs(m.net)));
                return (balances?.members || []).map((m) => (
                  <div className="bal-row" key={m.userId}>
                    <span className="bal-name">{m.userId === user.id ? 'You' : firstName(m.name)}</span>
                    <span className="bal-track">
                      <i className={m.net >= 0 ? 'pos' : 'neg'} style={{ width: `${(Math.abs(m.net) / max) * 50}%`, [m.net >= 0 ? 'left' : 'right']: '50%' }} />
                    </span>
                    <Money value={m.net} currency={cur} sign className={m.net > 0 ? 'pos' : m.net < 0 ? 'neg' : 'subtle'} />
                  </div>
                ));
              })()}
            </div>
          </div>
        </aside>
      </div>

      <button className="fab" onClick={() => setModal({ type: 'expense' })} aria-label="Add expense"><Plus size={24} /></button>

      {modal?.type === 'expense' && group && (
        <ExpenseModal group={group} members={members} expense={modal.expense} onClose={closeModal} onSaved={afterChange} />
      )}
      {modal?.type === 'settle' && balances && (
        <SettleModal group={group} members={members} balances={balances} preset={modal.preset} onClose={closeModal} onSaved={afterChange} />
      )}
      {modal?.type === 'invite' && group && (
        <InviteModal group={group} onClose={closeModal} onAdded={() => { toast('Member added'); load(); }} onReset={(code) => setGroup((g) => ({ ...g, invite_code: code }))} />
      )}
    </div>
  );
}
