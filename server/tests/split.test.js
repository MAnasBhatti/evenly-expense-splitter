import { describe, it, expect } from 'vitest';
import { computeShares } from '../src/services/split.js';
import { simplifyDebts } from '../src/services/balance.js';

const sum = (xs) => xs.reduce((s, x) => s + x.share, 0);
const ppl = (...ids) => ids.map((userId) => ({ userId }));

describe('computeShares', () => {
  it('splits equally and hands out leftover paisa', () => {
    const r = computeShares(10000, 'equal', ppl(1, 2, 3));
    expect(r.map((x) => x.share)).toEqual([3334, 3333, 3333]);
    expect(sum(r)).toBe(10000);
  });

  it('exact shares must match total', () => {
    expect(computeShares(5000, 'exact', [{ userId: 1, value: 2000 }, { userId: 2, value: 3000 }]).map((x) => x.share)).toEqual([2000, 3000]);
    expect(() => computeShares(5000, 'exact', [{ userId: 1, value: 2000 }, { userId: 2, value: 2000 }])).toThrow(/add up/);
  });

  it('percent split uses largest remainder and never loses a paisa', () => {
    const r = computeShares(10000, 'percent', [{ userId: 1, value: 33.33 }, { userId: 2, value: 33.33 }, { userId: 3, value: 33.34 }]);
    expect(sum(r)).toBe(10000);
    const r2 = computeShares(101, 'percent', [{ userId: 1, value: 50 }, { userId: 2, value: 50 }]);
    expect(sum(r2)).toBe(101);
    expect(() => computeShares(100, 'percent', [{ userId: 1, value: 50 }, { userId: 2, value: 40 }])).toThrow(/100%/);
  });

  it('rejects bad input', () => {
    expect(() => computeShares(0, 'equal', ppl(1))).toThrow();
    expect(() => computeShares(100, 'equal', [])).toThrow();
    expect(() => computeShares(100, 'equal', ppl(1, 1))).toThrow(/Duplicate/);
  });

  it('property: random equal/percent splits always sum to the total', () => {
    for (let t = 0; t < 2000; t++) {
      const amount = 1 + Math.floor(Math.random() * 10_000_000);
      const n = 1 + Math.floor(Math.random() * 12);
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      expect(sum(computeShares(amount, 'equal', ppl(...ids)))).toBe(amount);
      // random percentages in basis points summing to 10000
      const cuts = Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 10001)).sort((a, b) => a - b);
      const bps = [...cuts, 10000].map((c, i) => c - (i ? cuts[i - 1] : 0));
      expect(sum(computeShares(amount, 'percent', ids.map((userId, i) => ({ userId, value: bps[i] / 100 }))))).toBe(amount);
    }
  });
});

describe('simplifyDebts', () => {
  it('matches debtors to creditors', () => {
    const t = simplifyDebts([{ userId: 1, net: 600 }, { userId: 2, net: -400 }, { userId: 3, net: -200 }]);
    expect(t).toEqual([{ from: 2, to: 1, amount: 400 }, { from: 3, to: 1, amount: 200 }]);
  });

  it('property: payments clear every balance in at most n-1 transfers', () => {
    for (let t = 0; t < 1000; t++) {
      const n = 2 + Math.floor(Math.random() * 10);
      const nets = Array.from({ length: n - 1 }, () => Math.floor(Math.random() * 200001) - 100000);
      nets.push(-nets.reduce((a, b) => a + b, 0));
      const balances = nets.map((net, i) => ({ userId: i + 1, net }));
      const txns = simplifyDebts(balances);
      expect(txns.length).toBeLessThanOrEqual(n - 1);
      const after = Object.fromEntries(balances.map((b) => [b.userId, b.net]));
      for (const x of txns) {
        expect(x.from).not.toBe(x.to);
        expect(x.amount).toBeGreaterThan(0);
        after[x.from] += x.amount;
        after[x.to] -= x.amount;
      }
      expect(Object.values(after).every((v) => v === 0)).toBe(true);
    }
  });
});
