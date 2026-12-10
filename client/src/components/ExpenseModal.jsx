import { useMemo, useState } from 'react';
import { Trash2, Check } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { money, todayISO } from '../lib/format.js';
import { Avatar, CATEGORIES, CategoryIcon, Modal } from './ui.jsx';

const toMinor = (v) => Math.round((parseFloat(v) || 0) * 100);

export default function ExpenseModal({ group, members, expense, onClose, onSaved }) {
  const { user } = useAuth();
  const editing = Boolean(expense);
  const cur = group.currency;

  const [amount, setAmount] = useState(editing ? String(expense.amount_minor / 100) : '');
  const [description, setDescription] = useState(expense?.description || '');
  const [category, setCategory] = useState(expense?.category || 'food');
  const [paidBy, setPaidBy] = useState(expense?.paid_by ?? user.id);
  const [date, setDate] = useState(expense?.expense_date || todayISO());
  const [splitType, setSplitType] = useState(expense?.split_type || 'equal');
  const [selected, setSelected] = useState(() => new Set(editing ? expense.splits.map((s) => s.userId) : members.map((m) => m.id)));
  const [values, setValues] = useState(() => {
    const v = {};
    if (editing && expense.split_type !== 'equal') for (const s of expense.splits) v[s.userId] = String(s.inputValue ?? '');
    return v;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Include anyone in the expense who has since left the group, so edits keep working
  const people = useMemo(() => {
    const list = [...members];
    for (const s of expense?.splits || []) if (!list.some((m) => m.id === s.userId)) list.push({ id: s.userId, name: s.name });
    return list;
  }, [members, expense]);

  const total = toMinor(amount);
  const chosen = people.filter((p) => selected.has(p.id));

  const preview = useMemo(() => {
    if (splitType === 'equal') {
      if (!chosen.length || total <= 0) return {};
      const base = Math.floor(total / chosen.length);
      let rem = total - base * chosen.length;
      return Object.fromEntries(chosen.map((p) => [p.id, base + (rem-- > 0 ? 1 : 0)]));
    }
    return {};
  }, [splitType, chosen, total]);

  const assigned = splitType === 'exact'
    ? chosen.reduce((s, p) => s + toMinor(values[p.id]), 0)
    : splitType === 'percent' ? Math.round(chosen.reduce((s, p) => s + (parseFloat(values[p.id]) || 0), 0) * 100) / 100 : 0;
  const remaining = splitType === 'exact' ? total - assigned : splitType === 'percent' ? Math.round((100 - assigned) * 100) / 100 : 0;
  const balanced = splitType === 'equal' ? chosen.length > 0 : Math.abs(remaining) < (splitType === 'exact' ? 1 : 0.001);

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const evenOut = () => {
    if (!chosen.length) return;
    if (splitType === 'percent') {
      const base = Math.floor(10000 / chosen.length);
      let rem = 10000 - base * chosen.length;
      setValues(Object.fromEntries(chosen.map((p) => [p.id, String((base + (rem-- > 0 ? 1 : 0)) / 100)])));
    } else if (splitType === 'exact' && total > 0) {
      const base = Math.floor(total / chosen.length);
      let rem = total - base * chosen.length;
      setValues(Object.fromEntries(chosen.map((p) => [p.id, String((base + (rem-- > 0 ? 1 : 0)) / 100)])));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (total <= 0) return setError('Enter an amount');
    if (!chosen.length) return setError('Choose at least one person to split with');
    if (!balanced) return setError(splitType === 'exact' ? `Shares are ${money(Math.abs(remaining), cur)} ${remaining > 0 ? 'short of' : 'over'} the total` : `Percentages add up to ${assigned}%, not 100%`);
    setBusy(true);
    const body = {
      description, category, amount: total / 100, paidBy, splitType, expenseDate: date,
      participants: chosen.map((p) => ({ userId: p.id, ...(splitType === 'equal' ? {} : { value: parseFloat(values[p.id]) || 0 }) })),
    };
    try {
      await api(`/groups/${group.id}/expenses${editing ? `/${expense.id}` : ''}`, { method: editing ? 'PUT' : 'POST', body });
      onSaved(editing ? 'Expense updated' : `Added “${description}”`);
    } catch (err) { setError(err.message); setBusy(false); }
  };

  const del = async () => {
    if (!window.confirm(`Delete “${expense.description}”? Balances will be recalculated.`)) return;
    setBusy(true);
    try { await api(`/groups/${group.id}/expenses/${expense.id}`, { method: 'DELETE' }); onSaved('Expense deleted'); }
    catch (err) { setError(err.message); setBusy(false); }
  };

  return (
    <Modal title={editing ? 'Edit expense' : 'Add an expense'} subtitle={`${group.emoji} ${group.name}`} onClose={onClose} width={620}>
      <form className="modal-body" onSubmit={submit}>
        <div className="amount-row">
          <CategoryIcon category={category} size={64} />
          <div className="amount-inputs">
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What was it for?" maxLength={120} required autoFocus={!editing} />
            <div className="amount-wrap">
              <span className="amount-cur mono">{cur}</span>
              <input className="input input-lg" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} placeholder="0.00" required />
            </div>
          </div>
        </div>

        <div className="cat-chips">
          {Object.entries(CATEGORIES).map(([k, c]) => (
            <button type="button" key={k} className={`cat-chip ${category === k ? 'on' : ''}`} onClick={() => setCategory(k)}>
              <c.icon size={14} /> {c.label}
            </button>
          ))}
        </div>

        <div className="two-col">
          <label className="field"><span className="label">Paid by</span>
            <select className="input" value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))}>
              {people.map((p) => <option key={p.id} value={p.id}>{p.id === user.id ? 'You' : p.name}</option>)}
            </select>
          </label>
          <label className="field"><span className="label">Date</span>
            <input className="input" type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <div className="field">
          <div className="split-head">
            <span className="label">Split</span>
            <div className="segmented">
              {[['equal', 'Equally'], ['exact', 'Exact amounts'], ['percent', 'Percentages']].map(([k, l]) => (
                <button type="button" key={k} className={splitType === k ? 'on' : ''} onClick={() => setSplitType(k)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="split-list">
            {people.map((p) => {
              const on = selected.has(p.id);
              return (
                <div className={`split-person ${on ? 'on' : ''}`} key={p.id}>
                  <button type="button" className="check" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={`Include ${p.name}`}>{on && <Check size={14} />}</button>
                  <Avatar name={p.name} id={p.id} size={32} />
                  <span className="sp-name" onClick={() => toggle(p.id)}>{p.id === user.id ? 'You' : p.name}</span>
                  {splitType === 'equal' ? (
                    <span className="money subtle">{on && preview[p.id] != null ? money(preview[p.id], cur) : '—'}</span>
                  ) : (
                    <span className="sp-input">
                      <input className="input" inputMode="decimal" disabled={!on} value={values[p.id] ?? ''} placeholder="0"
                        onChange={(e) => setValues((v) => ({ ...v, [p.id]: e.target.value.replace(/[^\d.]/g, '') }))} />
                      <span className="mono subtle">{splitType === 'percent' ? '%' : cur}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          {splitType !== 'equal' && (
            <div className={`split-status ${balanced ? 'ok' : ''}`}>
              {balanced ? <span><Check size={14} /> Adds up perfectly</span>
                : <span>{splitType === 'exact' ? `${money(Math.abs(remaining), cur)} ${remaining > 0 ? 'left to assign' : 'over the total'}` : `${Math.abs(remaining)}% ${remaining > 0 ? 'left' : 'over'}`}</span>}
              <button type="button" className="btn btn-text" onClick={evenOut}>Split evenly</button>
            </div>
          )}
        </div>

        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="modal-actions">
          {editing && <button type="button" className="btn btn-danger" onClick={del} disabled={busy}><Trash2 size={16} /> Delete</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-dark" disabled={busy}>{busy ? <span className="spinner" /> : editing ? 'Save changes' : 'Add expense'}</button>
        </div>
      </form>
    </Modal>
  );
}
