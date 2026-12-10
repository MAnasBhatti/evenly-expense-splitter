import { Router } from 'express';
import { query, withTransaction } from '../db/index.js';
import { requireGroupMember } from '../middleware/auth.js';
import { parse, schemas } from '../validate.js';
import { getGroupNets, getUserGroupNets } from '../services/balance.js';
import { inviteCode } from '../services/demo.js';

const router = Router();

// All groups I'm in, with my net balance in each — powers the dashboard.
router.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT g.id, g.name, g.emoji, g.currency, g.created_at,
            (SELECT COUNT(*)::int FROM group_members WHERE group_id=g.id) AS member_count,
            (SELECT json_agg(json_build_object('id',u.id,'name',u.name) ORDER BY gm2.joined_at)
               FROM group_members gm2 JOIN users u ON u.id=gm2.user_id WHERE gm2.group_id=g.id) AS members,
            (SELECT COALESCE(SUM(amount_minor),0) FROM expenses WHERE group_id=g.id AND deleted_at IS NULL) AS total_spent,
            (SELECT COUNT(*)::int FROM expenses WHERE group_id=g.id AND deleted_at IS NULL) AS expense_count,
            GREATEST(g.created_at,
              (SELECT MAX(created_at) FROM expenses WHERE group_id=g.id AND deleted_at IS NULL),
              (SELECT MAX(created_at) FROM settlements WHERE group_id=g.id)) AS last_activity
       FROM groups g JOIN group_members gm ON gm.group_id=g.id
      WHERE gm.user_id=$1
   ORDER BY last_activity DESC`,
    [req.userId],
  );
  const nets = await getUserGroupNets(req.userId);
  const groups = rows.map((g) => ({ ...g, total_spent: Number(g.total_spent), my_net: nets[g.id] ?? 0 }));
  const totals = groups.reduce(
    (t, g) => {
      if (g.my_net > 0) t.owed += g.my_net; else t.owe += -g.my_net;
      return t;
    },
    { owed: 0, owe: 0 },
  );
  res.json({ groups, totals: { ...totals, net: totals.owed - totals.owe } });
});

router.post('/', async (req, res) => {
  const { name, emoji, currency } = parse(schemas.group, req.body);
  const group = await withTransaction(async (db) => {
    const { rows } = await db.query(
      'INSERT INTO groups (name, emoji, currency, invite_code, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [name, emoji || '🏠', currency || 'PKR', inviteCode(), req.userId],
    );
    await db.query("INSERT INTO group_members (group_id,user_id,role) VALUES ($1,$2,'admin')", [rows[0].id, req.userId]);
    return rows[0];
  });
  res.status(201).json({ group });
});

// Look up a group by invite code (to show "Join Flat 4B?" before joining)
router.get('/invite/:code', async (req, res) => {
  const { rows } = await query(
    `SELECT g.id, g.name, g.emoji, (SELECT COUNT(*)::int FROM group_members WHERE group_id=g.id) AS member_count,
            EXISTS(SELECT 1 FROM group_members WHERE group_id=g.id AND user_id=$2) AS already_member
       FROM groups g WHERE g.invite_code=$1`,
    [req.params.code.toUpperCase(), req.userId],
  );
  if (!rows.length) return res.status(404).json({ error: 'This invite link is invalid or was reset' });
  res.json({ group: rows[0] });
});

router.post('/join/:code', async (req, res) => {
  const { rows } = await query('SELECT id FROM groups WHERE invite_code=$1', [req.params.code.toUpperCase()]);
  if (!rows.length) return res.status(404).json({ error: 'This invite link is invalid or was reset' });
  await query('INSERT INTO group_members (group_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [rows[0].id, req.userId]);
  res.json({ groupId: rows[0].id });
});

router.get('/:groupId', requireGroupMember, async (req, res) => {
  const { rows } = await query('SELECT * FROM groups WHERE id=$1', [req.groupId]);
  const members = await query(
    `SELECT u.id, u.name, u.email, gm.role, gm.joined_at
       FROM group_members gm JOIN users u ON u.id=gm.user_id
      WHERE gm.group_id=$1 ORDER BY gm.joined_at`,
    [req.groupId],
  );
  res.json({ group: rows[0], members: members.rows, myRole: req.groupRole });
});

router.patch('/:groupId', requireGroupMember, async (req, res) => {
  const data = parse(schemas.group.partial(), req.body);
  const { rows } = await query(
    'UPDATE groups SET name=COALESCE($2,name), emoji=COALESCE($3,emoji), currency=COALESCE($4,currency) WHERE id=$1 RETURNING *',
    [req.groupId, data.name ?? null, data.emoji ?? null, data.currency ?? null],
  );
  res.json({ group: rows[0] });
});

router.delete('/:groupId', requireGroupMember, async (req, res) => {
  if (req.groupRole !== 'admin') return res.status(403).json({ error: 'Only a group admin can delete the group' });
  await query('DELETE FROM groups WHERE id=$1', [req.groupId]);
  res.status(204).end();
});

router.post('/:groupId/invite/reset', requireGroupMember, async (req, res) => {
  const { rows } = await query('UPDATE groups SET invite_code=$2 WHERE id=$1 RETURNING invite_code', [req.groupId, inviteCode()]);
  res.json({ inviteCode: rows[0].invite_code });
});

// Add someone who already has an Evenly account by email
router.post('/:groupId/members', requireGroupMember, async (req, res) => {
  const { email } = parse(schemas.addMember, req.body);
  const { rows } = await query('SELECT id, name, email FROM users WHERE email=$1', [email]);
  if (!rows.length) {
    return res.status(404).json({ error: 'No Evenly account uses that email yet — send them the invite link instead' });
  }
  const r = await query('INSERT INTO group_members (group_id,user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING user_id', [req.groupId, rows[0].id]);
  if (!r.rows.length) return res.status(409).json({ error: `${rows[0].name} is already in this group` });
  res.status(201).json({ member: { ...rows[0], role: 'member' } });
});

// Leave (yourself) or remove (admin) — only when their balance is settled
router.delete('/:groupId/members/:userId', requireGroupMember, async (req, res) => {
  const target = Number(req.params.userId);
  if (target !== req.userId && req.groupRole !== 'admin') {
    return res.status(403).json({ error: 'Only an admin can remove other members' });
  }
  const nets = await getGroupNets(req.groupId);
  const member = nets.find((n) => n.user_id === target);
  if (!member) return res.status(404).json({ error: 'Member not found' });
  if (member.net !== 0) {
    return res.status(409).json({ error: `${member.name} still has an unsettled balance. Settle up first.` });
  }
  await query('DELETE FROM group_members WHERE group_id=$1 AND user_id=$2', [req.groupId, target]);
  res.status(204).end();
});

export default router;
