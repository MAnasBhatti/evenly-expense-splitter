import { useState } from 'react';
import { Copy, Check, RefreshCw, MessageCircle } from 'lucide-react';
import { api } from '../lib/api.js';
import { Modal } from './ui.jsx';

export default function InviteModal({ group, onClose, onAdded, onReset }) {
  const link = `${window.location.origin}/join/${group.invite_code}`;
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { /* clipboard blocked */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800);
  };
  const add = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api(`/groups/${group.id}/members`, { method: 'POST', body: { email } }); setEmail(''); onAdded(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const reset = async () => {
    if (!window.confirm('Reset the invite link? The old link will stop working.')) return;
    const { inviteCode } = await api(`/groups/${group.id}/invite/reset`, { method: 'POST' });
    onReset(inviteCode);
  };
  const wa = `https://wa.me/?text=${encodeURIComponent(`Join “${group.name}” on Evenly so we can split expenses: ${link}`)}`;

  return (
    <Modal title="Invite friends" subtitle={`Anyone with the link can join ${group.emoji} ${group.name}.`} onClose={onClose}>
      <div className="modal-body">
        <div className="invite-link">
          <span className="mono">{link.replace(/^https?:\/\//, '')}</span>
          <button className="btn btn-dark btn-sm" onClick={copy}>{copied ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}</button>
        </div>
        <div className="invite-actions">
          <a className="btn btn-ghost btn-sm" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={15} /> Share on WhatsApp</a>
          <button className="btn btn-text btn-sm" onClick={reset}><RefreshCw size={14} /> Reset link</button>
        </div>
        <div className="divider"><span>or add by email</span></div>
        <form className="invite-email" onSubmit={add}>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="friend@example.com" required />
          <button className="btn btn-primary" disabled={busy}>{busy ? <span className="spinner" /> : 'Add'}</button>
        </form>
        <p className="subtle tiny">Works for people who already have an Evenly account.</p>
        {error && <p className="error-text">{error}</p>}
      </div>
    </Modal>
  );
}
