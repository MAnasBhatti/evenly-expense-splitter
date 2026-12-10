import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { currencies } from '../lib/format.js';
import { Modal } from './ui.jsx';
import { useToast } from './Toast.jsx';

const EMOJIS = ['🏠', '🏔️', '🍲', '✈️', '🎓', '🏖️', '🚗', '🎉', '☕', '🛒', '⚽', '💼'];

export default function CreateGroupModal({ onClose }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏠');
  const [currency, setCurrency] = useState('PKR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const toast = useToast();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { group } = await api('/groups', { method: 'POST', body: { name, emoji, currency } });
      toast(`${group.name} created. Now invite your friends.`);
      navigate(`/app/groups/${group.id}?invite=1`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title="New group" subtitle="A shared ledger for your flat, trip or circle." onClose={onClose}>
      <form className="modal-body" onSubmit={submit}>
        <div className="field">
          <span className="label">Pick an icon</span>
          <div className="emoji-grid">
            {EMOJIS.map((e) => (
              <button type="button" key={e} className={`emoji-btn ${emoji === e ? 'on' : ''}`} onClick={() => setEmoji(e)} aria-label={`Icon ${e}`}>{e}</button>
            ))}
          </div>
        </div>
        <label className="field"><span className="label">Group name</span>
          <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Flat 4B, Hunza trip, Hostel Block C" maxLength={60} required />
        </label>
        <label className="field"><span className="label">Currency</span>
          <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-dark" disabled={busy || !name.trim()}>{busy ? <span className="spinner" /> : 'Create group'}</button>
        </div>
      </form>
    </Modal>
  );
}
