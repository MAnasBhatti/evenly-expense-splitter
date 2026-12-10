import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { money } from '../lib/format.js';
import { Avatar, Modal } from './ui.jsx';

export default function SettleModal({ group, members, balances, preset, onClose, onSaved }) {
  const { user } = useAuth();
  const mine = balances.simplified.find((t) => t.from === user.id);
  const start = preset || mine || balances.simplified.find((t) => t.to === user.id) || null;
  const others = members.filter((m) => m.id !== user.id);

  const [from, setFrom] = useState(start?.from ?? user.id);
  const [to, setTo] = useState(start?.to ?? others[0]?.id);
  const [amount, setAmount] = useState(start ? String(start.amount / 100) : '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const name = (id) => (id === user.id ? 'You' : members.find((m) => m.id === id)?.name || '');
  const suggested = balances.simplified.find((t) => t.from === from && t.to === to);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (from === to) return setError('Pick two different people');
    setBusy(true);
    try {
      await api(`/groups/${group.id}/settlements`, { method: 'POST', body: { fromUser: from, toUser: to, amount: parseFloat(amount), note: note || undefined } });
      onSaved(`Recorded ${money(Math.round(parseFloat(amount) * 100), group.currency)} from ${name(from)} to ${name(to)}`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  if (!others.length) {
    return (
      <Modal title="Settle up" onClose={onClose}>
        <div className="modal-body"><p className="muted">Invite someone to this group first. There’s nobody to settle with yet.</p></div>
      </Modal>
    );
  }

  return (
    <Modal title="Settle up" subtitle="Record a payment made outside Evenly: cash, bank transfer or JazzCash." onClose={onClose}>
      <form className="modal-body" onSubmit={submit}>
        <div className="settle-pair">
          <div className="settle-person">
            <Avatar name={name(from)} id={from} size={56} />
            <select className="input" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.id === user.id ? 'You' : m.name}</option>)}
            </select>
          </div>
          <div className="settle-arrow"><span className="tiny subtle">paid</span><ArrowRight size={22} /></div>
          <div className="settle-person">
            <Avatar name={name(to)} id={to} size={56} />
            <select className="input" value={to} onChange={(e) => setTo(Number(e.target.value))}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.id === user.id ? 'You' : m.name}</option>)}
            </select>
          </div>
        </div>

        <div className="amount-wrap">
          <span className="amount-cur mono">{group.currency}</span>
          <input className="input input-lg" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.00" required autoFocus />
        </div>
        {suggested && (
          <p className="subtle tiny">
            Suggested: <button type="button" className="link-btn" onClick={() => setAmount(String(suggested.amount / 100))}>{money(suggested.amount, group.currency)}</button> settles this pair completely.
          </p>
        )}
        <label className="field"><span className="label">Note (optional)</span>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Paid via JazzCash" maxLength={140} />
        </label>
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy || !amount}>{busy ? <span className="spinner" /> : 'Record payment'}</button>
        </div>
      </form>
    </Modal>
  );
}
