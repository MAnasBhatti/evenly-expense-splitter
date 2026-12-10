import jwt from 'jsonwebtoken';
import { query } from '../db/index.js';
import { getEnv } from '../config.js';

const jwtSecret = () => getEnv('JWT_SECRET') || 'dev-only-secret-change-me';

export function signToken(user) {
  return jwt.sign({ sub: user.id, name: user.name }, jwtSecret(), { expiresIn: '30d' });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please sign in' });
  try {
    const payload = jwt.verify(token, jwtSecret());
    req.userId = Number(payload.sub);
    next();
  } catch {
    res.status(401).json({ error: 'Your session expired — please sign in again' });
  }
}

/** Ensures req.userId belongs to the group in :groupId (or req.groupId set earlier). */
export async function requireGroupMember(req, res, next) {
  const groupId = Number(req.params.groupId ?? req.groupId);
  if (!Number.isInteger(groupId)) return res.status(400).json({ error: 'Invalid group' });
  const { rows } = await query('SELECT role FROM group_members WHERE group_id=$1 AND user_id=$2', [groupId, req.userId]);
  if (!rows.length) return res.status(403).json({ error: 'You are not a member of this group' });
  req.groupId = groupId;
  req.groupRole = rows[0].role;
  next();
}
