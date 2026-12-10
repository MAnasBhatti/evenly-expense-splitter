// Pure money-splitting logic. Everything is in integer minor units (paisa).
export class SplitError extends Error {
  constructor(message) { super(message); this.status = 400; }
}

/**
 * Turn an expense into per-person shares that always sum exactly to `amount`.
 * @param {number} amount        total in minor units (integer > 0)
 * @param {'equal'|'exact'|'percent'} splitType
 * @param {{userId:number, value?:number}[]} participants
 *        value = exact amount in minor units (exact) or percentage 0-100 (percent)
 * @returns {{userId:number, share:number, inputValue:number|null}[]}
 */
export function computeShares(amount, splitType, participants) {
  if (!Number.isInteger(amount) || amount <= 0) throw new SplitError('Amount must be a positive integer');
  if (!participants?.length) throw new SplitError('Pick at least one person to split with');
  const ids = participants.map((p) => p.userId);
  if (new Set(ids).size !== ids.length) throw new SplitError('Duplicate participant');

  if (splitType === 'equal') {
    const n = participants.length;
    const base = Math.floor(amount / n);
    let remainder = amount - base * n; // leftover paisa, handed out one at a time
    return participants.map((p) => ({
      userId: p.userId,
      share: base + (remainder-- > 0 ? 1 : 0),
      inputValue: null,
    }));
  }

  if (splitType === 'exact') {
    const shares = participants.map((p) => {
      if (!Number.isInteger(p.value) || p.value < 0) throw new SplitError('Exact shares must be non-negative amounts');
      return { userId: p.userId, share: p.value, inputValue: p.value / 100 };
    });
    const sum = shares.reduce((s, x) => s + x.share, 0);
    if (sum !== amount) {
      throw new SplitError(`Exact shares add up to ${(sum / 100).toFixed(2)} but the total is ${(amount / 100).toFixed(2)}`);
    }
    return shares;
  }

  if (splitType === 'percent') {
    // Work in basis points (1% = 100bp) so 33.33% is an integer.
    const bps = participants.map((p) => {
      if (typeof p.value !== 'number' || p.value < 0 || p.value > 100) throw new SplitError('Percentages must be between 0 and 100');
      return Math.round(p.value * 100);
    });
    const totalBp = bps.reduce((a, b) => a + b, 0);
    if (totalBp !== 10000) throw new SplitError(`Percentages add up to ${(totalBp / 100).toFixed(2)}%, not 100%`);

    // Largest-remainder method: floor everything, then give leftover paisa
    // to the people with the biggest fractional parts.
    const raw = bps.map((bp, i) => {
      const exact = (amount * bp) / 10000;
      return { i, floor: Math.floor(exact), frac: exact - Math.floor(exact) };
    });
    let leftover = amount - raw.reduce((s, r) => s + r.floor, 0);
    const order = [...raw].sort((a, b) => b.frac - a.frac || a.i - b.i);
    const extra = new Array(raw.length).fill(0);
    for (const r of order) { if (leftover-- <= 0) break; extra[r.i] = 1; }

    return participants.map((p, i) => ({
      userId: p.userId,
      share: raw[i].floor + extra[i],
      inputValue: p.value,
    }));
  }

  throw new SplitError('Unknown split type');
}
