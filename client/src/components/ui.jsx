import { useEffect } from 'react';
import { X, Utensils, Home, Plane, Zap, ShoppingBasket, ShoppingBag, PartyPopper, Receipt } from 'lucide-react';
import { avatarColor, initials, money } from '../lib/format.js';
import { useCountUp } from '../lib/motion.js';

export function Logo({ light = false }) {
  return (
    <span className={`logo ${light ? 'logo-light' : ''}`}>
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill={light ? '#D2F36B' : '#0F2E26'} />
        <path d="M20 24h24M20 40h24" stroke={light ? '#0F2E26' : '#D2F36B'} strokeWidth="6" strokeLinecap="round" />
      </svg>
      Evenly
    </span>
  );
}

export function Avatar({ name, id, size = 36 }) {
  return (
    <span className="avatar" style={{ '--size': `${size}px`, background: avatarColor(id) }} title={name}>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ people = [], max = 4, size = 30 }) {
  const shown = people.slice(0, max);
  return (
    <span className="avatar-stack">
      {shown.map((p) => <Avatar key={p.id} id={p.id} name={p.name} size={size} />)}
      {people.length > max && <span className="avatar" style={{ '--size': `${size}px`, background: 'var(--paper-2)' }}>+{people.length - max}</span>}
    </span>
  );
}

export function Money({ value, currency, sign, abs, className = '' }) {
  const shown = useCountUp(value, { duration: 800 });
  return <span className={`money ${className}`}>{money(Math.round(shown), currency, { sign, abs })}</span>;
}

export function Modal({ title, subtitle, onClose, children, width = 520 }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: width }} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <div>
            <h2 className="display">{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        {children}
      </div>
    </div>
  );
}

export const CATEGORIES = {
  food: { label: 'Food & drinks', icon: Utensils, tint: '#f5c9a8' },
  groceries: { label: 'Groceries', icon: ShoppingBasket, tint: '#d9e7b9' },
  rent: { label: 'Rent', icon: Home, tint: '#bfe0d2' },
  utilities: { label: 'Bills & utilities', icon: Zap, tint: '#f7e19a' },
  travel: { label: 'Travel', icon: Plane, tint: '#c7d8f5' },
  shopping: { label: 'Shopping', icon: ShoppingBag, tint: '#e8d3f0' },
  fun: { label: 'Fun', icon: PartyPopper, tint: '#f3b9b0' },
  other: { label: 'Other', icon: Receipt, tint: '#e6e1d4' },
};

export function CategoryIcon({ category = 'other', size = 44 }) {
  const c = CATEGORIES[category] || CATEGORIES.other;
  const Icon = c.icon;
  return (
    <span className="cat-icon" style={{ width: size, height: size, background: c.tint }}>
      <Icon size={size * 0.42} strokeWidth={1.8} />
    </span>
  );
}

export function FullPageLoader() {
  return <div className="full-loader"><span className="spinner" /></div>;
}

export function Skeleton({ h = 20, w = '100%', r = 8 }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} />;
}
