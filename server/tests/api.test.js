import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/index.js';

const app = createApp();
const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function register(name) {
  const res = await request(app).post('/api/auth/register')
    .send({ name, email: `${name.toLowerCase()}@test.dev`, password: 'password123' });
  expect(res.status).toBe(201);
  return res.body;
}

describe('Evenly API', () => {
  let ali, sara, bilal, outsider, groupId, inviteCode;

  beforeAll(async () => {
    await migrate();
    ali = await register('Ali');
    sara = await register('Sara');
    bilal = await register('Bilal');
    outsider = await register('Zed');
  });
  afterAll(() => pool.end());

  it('rejects duplicate email and bad login', async () => {
    expect((await request(app).post('/api/auth/register').send({ name: 'Ali', email: 'ali@test.dev', password: 'password123' })).status).toBe(409);
    expect((await request(app).post('/api/auth/login').send({ email: 'ali@test.dev', password: 'nope' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'ali@test.dev', password: 'password123' })).status).toBe(200);
  });

  it('creates a group and others join by invite code', async () => {
    const res = await request(app).post('/api/groups').set(auth(ali.token)).send({ name: 'Flat 4B', emoji: '🏠' });
    expect(res.status).toBe(201);
    groupId = res.body.group.id;
    inviteCode = res.body.group.invite_code;
    expect((await request(app).post(`/api/groups/join/${inviteCode}`).set(auth(sara.token))).status).toBe(200);
    const add = await request(app).post(`/api/groups/${groupId}/members`).set(auth(ali.token)).send({ email: 'bilal@test.dev' });
    expect(add.status).toBe(201);
    const g = await request(app).get(`/api/groups/${groupId}`).set(auth(sara.token));
    expect(g.body.members).toHaveLength(3);
  });

  it('blocks non-members (403)', async () => {
    expect((await request(app).get(`/api/groups/${groupId}/expenses`).set(auth(outsider.token))).status).toBe(403);
    expect((await request(app).get(`/api/groups/${groupId}/expenses`)).status).toBe(401);
  });

  it('adds expenses and computes balances that sum to zero', async () => {
    const ids = [ali.user.id, sara.user.id, bilal.user.id];
    // Ali pays 900 split equally → each owes 300
    let r = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(ali.token)).send({
      description: 'Groceries', amount: 900, paidBy: ali.user.id, splitType: 'equal', category: 'groceries',
      participants: ids.map((userId) => ({ userId })),
    });
    expect(r.status).toBe(201);
    // Sara pays 300 for Bilal only (payer not in split)
    r = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(sara.token)).send({
      description: 'Bilal’s ticket', amount: 300, paidBy: sara.user.id, splitType: 'exact',
      participants: [{ userId: bilal.user.id, value: 300 }],
    });
    expect(r.status).toBe(201);
    // Invalid exact split → 400
    r = await request(app).post(`/api/groups/${groupId}/expenses`).set(auth(sara.token)).send({
      description: 'Bad', amount: 300, paidBy: sara.user.id, splitType: 'exact',
      participants: [{ userId: bilal.user.id, value: 100 }],
    });
    expect(r.status).toBe(400);

    const b = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(bilal.token));
    const net = Object.fromEntries(b.body.members.map((m) => [m.userId, m.net]));
    expect(net[ali.user.id]).toBe(60000);
    expect(net[sara.user.id]).toBe(0);
    expect(net[bilal.user.id]).toBe(-60000);
    expect(b.body.members.reduce((s, m) => s + m.net, 0)).toBe(0);
    expect(b.body.simplified).toEqual([expect.objectContaining({ from: bilal.user.id, to: ali.user.id, amount: 60000 })]);
  });

  it('cannot remove a member with an unsettled balance', async () => {
    expect((await request(app).delete(`/api/groups/${groupId}/members/${bilal.user.id}`).set(auth(bilal.token))).status).toBe(409);
  });

  it('settle up clears the balance', async () => {
    const r = await request(app).post(`/api/groups/${groupId}/settlements`).set(auth(bilal.token)).send({ toUser: ali.user.id, amount: 600 });
    expect(r.status).toBe(201);
    const b = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(ali.token));
    expect(b.body.members.every((m) => m.net === 0)).toBe(true);
    expect(b.body.simplified).toEqual([]);
  });

  it('editing and deleting expenses recomputes balances', async () => {
    const list = await request(app).get(`/api/groups/${groupId}/expenses`).set(auth(ali.token));
    const groceries = list.body.expenses.find((e) => e.description === 'Groceries');
    const ids = [ali.user.id, sara.user.id, bilal.user.id];
    const r = await request(app).put(`/api/groups/${groupId}/expenses/${groceries.id}`).set(auth(ali.token)).send({
      description: 'Groceries', amount: 1000, paidBy: ali.user.id, splitType: 'percent',
      participants: ids.map((userId, i) => ({ userId, value: [50, 25, 25][i] })),
    });
    expect(r.status).toBe(200);
    expect(r.body.expense.splits.reduce((s, x) => s + x.share, 0)).toBe(100000);
    let b = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(ali.token));
    expect(b.body.members.reduce((s, m) => s + m.net, 0)).toBe(0);

    expect((await request(app).delete(`/api/groups/${groupId}/expenses/${groceries.id}`).set(auth(ali.token))).status).toBe(204);
    b = await request(app).get(`/api/groups/${groupId}/balances`).set(auth(ali.token));
    expect(b.body.members.reduce((s, m) => s + m.net, 0)).toBe(0);
  });

  it('dashboard returns my net per group', async () => {
    const r = await request(app).get('/api/groups').set(auth(sara.token));
    expect(r.status).toBe(200);
    expect(r.body.groups[0]).toHaveProperty('my_net');
    expect(r.body.totals).toHaveProperty('net');
  });

  it('demo workspace logs in with seeded data', async () => {
    const r = await request(app).post('/api/auth/demo');
    expect(r.status).toBe(201);
    const g = await request(app).get('/api/groups').set(auth(r.body.token));
    expect(g.body.groups.length).toBe(2);
    const flat = g.body.groups.find((x) => x.name.startsWith('Flat'));
    const b = await request(app).get(`/api/groups/${flat.id}/balances`).set(auth(r.body.token));
    expect(b.body.members.reduce((s, m) => s + m.net, 0)).toBe(0);
    expect(b.body.simplified.length).toBeGreaterThan(0);
    const act = await request(app).get(`/api/groups/${flat.id}/activity`).set(auth(r.body.token));
    expect(act.body.activity.length).toBe(6);
  });
});
