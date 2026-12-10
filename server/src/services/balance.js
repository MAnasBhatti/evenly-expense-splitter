import { query } from '../db/index.js';

/**
 * Net position of every member of a group, computed live from the ledger.
 *   net = paid for expenses − own shares + settlements paid out − settlements received
 * net > 0 → the group owes them; net < 0 → they owe the group. Nets always sum to 0.
 */
export async function getGroupNets(groupId, db = { query }) {
  const { rows } = await db.query(
    `SELECT u.id AS user_id, u.name, u.email,
            COALESCE(paid.total,0) - COALESCE(owed.total,0)
          + COALESCE(sent.total,0) - COALESCE(recv.total,0) AS net,
            COALESCE(paid.total,0) AS total_paid,
            COALESCE(owed.total,0) AS total_share
       FROM group_members gm
       JOIN users u ON u.id = gm.user_id
  LEFT JOIN (SELECT paid_by uid, SUM(amount_minor) total FROM expenses
              WHERE group_id = $1 AND deleted_at IS NULL GROUP BY paid_by) paid ON paid.uid = u.id
  LEFT JOIN (SELECT s.user_id uid, SUM(s.share_minor) total
               FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
              WHERE e.group_id = $1 AND e.deleted_at IS NULL GROUP BY s.user_id) owed ON owed.uid = u.id
  LEFT JOIN (SELECT from_user uid, SUM(amount_minor) total FROM settlements
              WHERE group_id = $1 GROUP BY from_user) sent ON sent.uid = u.id
  LEFT JOIN (SELECT to_user uid, SUM(amount_minor) total FROM settlements
              WHERE group_id = $1 GROUP BY to_user) recv ON recv.uid = u.id
      WHERE gm.group_id = $1
   ORDER BY u.name`,
    [groupId],
  );
  return rows.map((r) => ({ ...r, net: Number(r.net), total_paid: Number(r.total_paid), total_share: Number(r.total_share) }));
}

/**
 * Greedy debt simplification: repeatedly match the biggest debtor with the
 * biggest creditor. Produces at most n−1 payments.
 * @param {{userId:number, net:number}[]} balances
 * @returns {{from:number, to:number, amount:number}[]}
 */
export function simplifyDebts(balances) {
  const creditors = balances.filter((b) => b.net > 0).map((b) => ({ ...b })).sort((a, b) => b.net - a.net || a.userId - b.userId);
  const debtors = balances.filter((b) => b.net < 0).map((b) => ({ ...b, net: -b.net })).sort((a, b) => b.net - a.net || a.userId - b.userId);
  const txns = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].net, creditors[j].net);
    if (amount > 0) txns.push({ from: debtors[i].userId, to: creditors[j].userId, amount });
    debtors[i].net -= amount;
    creditors[j].net -= amount;
    if (debtors[i].net === 0) i++;
    if (creditors[j].net === 0) j++;
  }
  return txns;
}

/** Net of one user across all their groups (for the dashboard). */
export async function getUserGroupNets(userId) {
  const { rows } = await query(
    `SELECT g.id AS group_id,
            COALESCE((SELECT SUM(amount_minor) FROM expenses WHERE group_id=g.id AND paid_by=$1 AND deleted_at IS NULL),0)
          - COALESCE((SELECT SUM(s.share_minor) FROM expense_splits s JOIN expenses e ON e.id=s.expense_id
                       WHERE e.group_id=g.id AND s.user_id=$1 AND e.deleted_at IS NULL),0)
          + COALESCE((SELECT SUM(amount_minor) FROM settlements WHERE group_id=g.id AND from_user=$1),0)
          - COALESCE((SELECT SUM(amount_minor) FROM settlements WHERE group_id=g.id AND to_user=$1),0) AS net
       FROM groups g JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = $1`,
    [userId],
  );
  return Object.fromEntries(rows.map((r) => [r.group_id, Number(r.net)]));
}
