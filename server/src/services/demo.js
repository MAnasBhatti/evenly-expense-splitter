import bcrypt from 'bcryptjs';
import { customAlphabet } from 'nanoid';
import { query, withTransaction } from '../db/index.js';
import { computeShares } from './split.js';

const rand = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 10);
export const inviteCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

/** Creates a throwaway user plus three housemates and a realistic month of expenses. */
export async function createDemoWorkspace() {
  return withTransaction(async (db) => {
    const tag = rand();
    const hash = await bcrypt.hash(rand(), 4);
    const mk = async (name, slug) => {
      const { rows } = await db.query(
        'INSERT INTO users (name,email,password_hash,is_demo) VALUES ($1,$2,$3,true) RETURNING *',
        [name, `${slug}.${tag}@demo.evenly`, hash],
      );
      return rows[0];
    };
    const me = await mk('You (Demo)', 'you');
    const ali = await mk('Ali Raza', 'ali');
    const sara = await mk('Sara Khan', 'sara');
    const bilal = await mk('Bilal Ahmed', 'bilal');
    const people = [me, ali, sara, bilal];

    const addGroup = async (name, emoji, members) => {
      const { rows } = await db.query(
        'INSERT INTO groups (name, emoji, invite_code, created_by) VALUES ($1,$2,$3,$4) RETURNING *',
        [name, emoji, inviteCode(), me.id],
      );
      for (const m of members) {
        await db.query('INSERT INTO group_members (group_id,user_id,role) VALUES ($1,$2,$3)', [rows[0].id, m.id, m.id === me.id ? 'admin' : 'member']);
      }
      return rows[0];
    };

    const addExpense = async (g, desc, cat, rupees, payer, members, daysAgo) => {
      const amount = rupees * 100;
      const shares = computeShares(amount, 'equal', members.map((m) => ({ userId: m.id })));
      const { rows } = await db.query(
        `INSERT INTO expenses (group_id,description,category,amount_minor,paid_by,split_type,expense_date,created_by)
         VALUES ($1,$2,$3,$4,$5,'equal', CURRENT_DATE - $6::int, $7) RETURNING id`,
        [g.id, desc, cat, amount, payer.id, daysAgo, payer.id],
      );
      for (const s of shares) {
        await db.query('INSERT INTO expense_splits (expense_id,user_id,share_minor) VALUES ($1,$2,$3)', [rows[0].id, s.userId, s.share]);
      }
    };

    const flat = await addGroup('Flat 4B — G-11', '🏠', people);
    await addExpense(flat, 'December rent', 'rent', 85000, me, people, 9);
    await addExpense(flat, 'Electricity bill (IESCO)', 'utilities', 14200, ali, people, 7);
    await addExpense(flat, 'Weekly groceries — Metro', 'groceries', 18650, sara, people, 5);
    await addExpense(flat, 'Internet — Nayatel', 'utilities', 4500, bilal, people, 4);
    await addExpense(flat, 'Biryani night', 'food', 3600, me, people, 2);
    await db.query(
      'INSERT INTO settlements (group_id,from_user,to_user,amount_minor,note,created_by) VALUES ($1,$2,$3,$4,$5,$2)',
      [flat.id, bilal.id, me.id, 1000000, 'Part of rent'],
    );

    const trip = await addGroup('Hunza trip', '🏔️', [me, ali, sara]);
    await addExpense(trip, 'Hotel — Karimabad, 2 nights', 'travel', 27000, ali, [me, ali, sara], 20);
    await addExpense(trip, 'Fuel + tolls', 'travel', 16500, me, [me, ali, sara], 21);
    await addExpense(trip, 'Cafe de Hunza', 'food', 4800, sara, [me, ali, sara], 19);

    return me;
  });
}

/** Demo data is disposable — clear anything older than a day. */
export async function cleanupDemoData() {
  await query(`DELETE FROM groups WHERE created_by IN (SELECT id FROM users WHERE is_demo AND created_at < now() - interval '1 day')`);
  await query(`DELETE FROM users WHERE is_demo AND created_at < now() - interval '1 day'`);
}
