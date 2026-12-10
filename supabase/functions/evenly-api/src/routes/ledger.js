// Expenses, balances and settlements for one group. Mounted at /api/groups/:groupId
import { Router } from 'express';
import { query, withTransaction } from '../db/index.js';
import { requireGroupMember } from '../middleware/auth.js';
import { parse, schemas, toMinor } from '../validate.js';
import { computeShares } from '../services/split.js';
import { getGroupNets, simplifyDebts } from '../services/balance.js';

const router = Router({ mergeParams: true });
router.use(requireGroupMember);

async function memberIds(groupId, db = { query }) {
  const { rows } = await db.query('SELECT user_id FROM group_members WHERE group_id=$1', [groupId]);
  return new Set(rows.map((r) => r.user_id));
}

const EXPENSE_SELECT = `
  SELECT e.id, e.description, e.category, e.amount_minor, e.paid_by, e.split_type,
         to_char(e.expense_date,'YYYY-MM-DD') AS expense_date, e.created_at, e.updated_at, e.created_by,
         pu.name AS paid_by_name,
         (SELECT json_agg(json_build_object('userId',s.user_id,'name',u.name,'share',s.share_minor,'inputValue',s.input_value) ORDER BY u.name)
            FROM expense_splits s JOIN users u ON u.id=s.user_id WHERE s.expense_id=e.id) AS splits
    FROM expenses e JOIN users pu ON pu.id = e.paid_by`;

/** Validates input against group membership and writes expense + splits atomically. */
async function saveExpense(req, existingId = null) {
  const body = parse(schemas.expense, req.body);
  const amount = toMinor(body.amount);
  const participants = body.participants.map((p) => ({
    userId: p.userId,
    value: body.splitType === 'exact' ? toMinor(p.value ?? 0) : p.value,
  }));
  const shares = computeShares(amount, body.splitType, participants);

  return withTransaction(async (db) => {
    const members = await memberIds(req.groupId, db);
    if (!members.has(body.paidBy)) throw Object.assign(new Error('The payer must be a group member'), { status: 400 });
    for (const s of shares) {
      if (!members.has(s.userId)) throw Object.assign(new Error('Everyone in the split must be a group member'), { status: 400 });
    }

    let id = existingId;
    if (existingId) {
      const r = await db.query(
        `UPDATE expenses SET description=$3, category=$4, amount_minor=$5, paid_by=$6, split_type=$7,
                expense_date=COALESCE($8::date, expense_date), updated_at=now()
          WHERE id=$1 AND group_id=$2 AND deleted_at IS NULL RETURNING id`,
        [existingId, req.groupId, body.description, body.category, amount, body.paidBy, body.splitType, body.expenseDate ?? null],
      );
      if (!r.rows.length) throw Object.assign(new Error('Expense not found'), { status: 404 });
      await db.query('DELETE FROM expense_splits WHERE expense_id=$1', [existingId]);
    } else {
      const r = await db.query(
        `INSERT INTO expenses (group_id,description,category,amount_minor,paid_by,split_type,expense_date,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,COALESCE($7::date,CURRENT_DATE),$8) RETURNING id`,
        [req.groupId, body.description, body.category, amount, body.paidBy, body.splitType, body.expenseDate ?? null, req.userId],
      );
      id = r.rows[0].id;
    }
    for (const s of shares) {
      await db.query('INSERT INTO expense_splits (expense_id,user_id,share_minor,input_value) VALUES ($1,$2,$3,$4)', [id, s.userId, s.share, s.inputValue]);
    }
    const { rows } = await db.query(`${EXPENSE_SELECT} WHERE e.id=$1`, [id]);
    return rows[0];
  });
}

router.get('/expenses', async (req, res) => {
  const { rows } = await query(
    `${EXPENSE_SELECT} WHERE e.group_id=$1 AND e.deleted_at IS NULL ORDER BY e.expense_date DESC, e.id DESC`,
    [req.groupId],
  );
  res.json({ expenses: rows });
});

router.post('/expenses', async (req, res) => {
  res.status(201).json({ expense: await saveExpense(req) });
});

router.put('/expenses/:expenseId', async (req, res) => {
  res.json({ expense: await saveExpense(req, Number(req.params.expenseId)) });
});

router.delete('/expenses/:expenseId', async (req, res) => {
  const r = await query(
    'UPDATE expenses SET deleted_at=now() WHERE id=$1 AND group_id=$2 AND deleted_at IS NULL RETURNING id',
    [Number(req.params.expenseId), req.groupId],
  );
  if (!r.rows.length) return res.status(404).json({ error: 'Expense not found' });
  res.status(204).end();
});

router.get('/balances', async (req, res) => {
  const nets = await getGroupNets(req.groupId);
  const simplified = simplifyDebts(nets.map((n) => ({ userId: n.user_id, net: n.net })));
  const names = Object.fromEntries(nets.map((n) => [n.user_id, n.name]));
  res.json({
    members: nets.map((n) => ({ userId: n.user_id, name: n.name, net: n.net, totalPaid: n.total_paid, totalShare: n.total_share })),
    simplified: simplified.map((t) => ({ ...t, fromName: names[t.from], toName: names[t.to] })),
  });
});

router.get('/settlements', async (req, res) => {
  const { rows } = await query(
    `SELECT s.*, fu.name AS from_name, tu.name AS to_name
       FROM settlements s JOIN users fu ON fu.id=s.from_user JOIN users tu ON tu.id=s.to_user
      WHERE s.group_id=$1 ORDER BY s.created_at DESC`,
    [req.groupId],
  );
  res.json({ settlements: rows });
});

// "Settle up": record a payment. Defaults to me paying someone.
router.post('/settlements', async (req, res) => {
  const body = parse(schemas.settlement, req.body);
  const fromUser = body.fromUser ?? req.userId;
  if (fromUser === body.toUser) return res.status(400).json({ error: "You can't settle up with yourself" });
  const members = await memberIds(req.groupId);
  if (!members.has(fromUser) || !members.has(body.toUser)) {
    return res.status(400).json({ error: 'Both people must be in this group' });
  }
  const { rows } = await query(
    `INSERT INTO settlements (group_id,from_user,to_user,amount_minor,note,created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [req.groupId, fromUser, body.toUser, toMinor(body.amount), body.note || null, req.userId],
  );
  res.status(201).json({ settlement: rows[0] });
});

router.delete('/settlements/:settlementId', async (req, res) => {
  const r = await query('DELETE FROM settlements WHERE id=$1 AND group_id=$2 RETURNING id', [Number(req.params.settlementId), req.groupId]);
  if (!r.rows.length) return res.status(404).json({ error: 'Payment not found' });
  res.status(204).end();
});

// Unified timeline of expenses + payments
router.get('/activity', async (req, res) => {
  const { rows } = await query(
    `SELECT * FROM (
       SELECT 'expense' AS kind, e.id, e.description AS title, e.category, e.amount_minor, e.paid_by AS actor_id, u.name AS actor_name,
              NULL::int AS to_id, NULL AS to_name, e.created_at
         FROM expenses e JOIN users u ON u.id=e.paid_by WHERE e.group_id=$1 AND e.deleted_at IS NULL
       UNION ALL
       SELECT 'payment', s.id, COALESCE(s.note,'Payment'), NULL, s.amount_minor, s.from_user, fu.name, s.to_user, tu.name, s.created_at
         FROM settlements s JOIN users fu ON fu.id=s.from_user JOIN users tu ON tu.id=s.to_user WHERE s.group_id=$1
     ) t ORDER BY created_at DESC LIMIT 50`,
    [req.groupId],
  );
  res.json({ activity: rows });
});

export default router;
