import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db/index.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { parse, schemas } from '../validate.js';
import { createDemoWorkspace } from '../services/demo.js';

const router = Router();
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, isDemo: u.is_demo });

router.post('/register', async (req, res) => {
  const { name, email, password } = parse(schemas.register, req.body);
  const exists = await query('SELECT 1 FROM users WHERE email=$1', [email]);
  if (exists.rows.length) return res.status(409).json({ error: 'An account with this email already exists' });
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3) RETURNING *',
    [name, email, hash],
  );
  res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
});

router.post('/login', async (req, res) => {
  const { email, password } = parse(schemas.login, req.body);
  const { rows } = await query('SELECT * FROM users WHERE email=$1', [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

// One-click sandbox: a fresh demo user with a pre-filled group.
router.post('/demo', async (_req, res) => {
  const user = await createDemoWorkspace();
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query('SELECT * FROM users WHERE id=$1', [req.userId]);
  if (!rows.length) return res.status(401).json({ error: 'Account not found' });
  res.json({ user: publicUser(rows[0]) });
});

export default router;
