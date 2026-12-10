const SYMBOLS = { PKR: 'Rs', USD: '$', EUR: '€', GBP: '£', INR: '₹', AED: 'AED' };

/** Format minor units (paisa) as money, e.g. 125050 → "Rs 1,250.50" */
export function money(minor, currency = 'PKR', { sign = false, abs = false } = {}) {
  const v = abs ? Math.abs(minor) : minor;
  const n = Math.abs(v) / 100;
  const body = n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const sym = SYMBOLS[currency] ?? currency;
  const pre = v < 0 ? '−' : sign && v > 0 ? '+' : '';
  return `${pre}${sym} ${body}`;
}

export const currencies = Object.keys(SYMBOLS);

export function initials(name = '') {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

const AVATAR_COLORS = ['#d2f36b', '#f5c9a8', '#bfe0d2', '#e8d3f0', '#f7e19a', '#c7d8f5', '#f3b9b0', '#d9e7b9'];
export function avatarColor(id = 0) {
  return AVATAR_COLORS[Math.abs(Number(id)) % AVATAR_COLORS.length];
}

export function firstName(name = '') {
  if (name.startsWith('You')) return 'You';
  return name.split(' ')[0];
}

export function relativeDate(input) {
  const d = new Date(input);
  const days = Math.round((Date.now() - d.getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function shortDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return { day: d.getDate(), month: d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase() };
}

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
