# Evenly: split the bill, not the friendship

**Live app:** https://evenly-splitter.vercel.app

## 🎬 Demo video

[![Evenly demo: click to watch the full video with narration](docs/demo/preview.gif)](docs/demo/Evenly-demo.mp4)

**[▶ Watch the full demo (2½ min, narrated, captioned)](docs/demo/Evenly-demo.mp4)**. Direct download: [Evenly-demo.mp4](https://github.com/MAnasBhatti/evenly-expense-splitter/raw/main/docs/demo/Evenly-demo.mp4)

The video walks through the whole product with three real accounts:
1. **Anas** signs up and creates the group *Flat 4B — G-11*
2. He copies the **invite link** and shares it
3. **Ali** opens the link on his phone, creates an account and **joins in one tap**. Sara joins the same way
4. Ali adds *Weekly groceries, Rs 3,000*, split **equally**
5. Anas adds *Electricity bill, Rs 6,000*, split **by percentage** (25 / 25 / 50)
6. Live **balances** and the **fewest-payments** suggestions
7. **Sara settles up** by JazzCash, and every balance updates instantly
8. The **activity feed** and **dashboard**

<sub>Recorded from the real app with Playwright, narrated with an open-source text-to-speech voice (Kokoro, "Michael"), captions burned in with ffmpeg. Scripts: [`docs/demo`](docs/demo).</sub>

---

Evenly is a Splitwise-style expense splitter for roommates, trips and hostel mates. You create groups, add expenses, and it works out who owes whom and records payments when you settle up.

| Layer | Stack | Hosted on |
|---|---|---|
| Frontend | React 19 + Vite, hand-written CSS design system, lucide icons | Vercel |
| Backend | Express 5, JWT auth, Zod validation | **Supabase Edge Function** `evenly-api` (live) · Render (`evenly-api`, optional) |
| Database | PostgreSQL | Supabase (`evenly` project) |

## Features
- **Groups**: emoji, currency, invite links (with WhatsApp share and reset), add members by email, leave/remove (only once settled), delete (admin)
- **Expenses**: equal / exact / percentage splits, 8 categories, dates, edit & delete (soft-delete)
- **Automatic balances**: computed live with SQL aggregation; nets always sum to zero
- **Debt simplification**: greedy matching, at most *n − 1* payments
- **Settle up**: record payments with notes, undo payments
- **Activity feed**, **dashboard** totals, and a **one-click demo sandbox** (auto-deleted after 24h)

## Design system
- **Color, 60-30-10**: Paper `#F4F1EA` (60%), Forest `#0F2E26` (30%), Lime `#D2F36B` (10%, used only for primary actions). Text contrast is at least 4.5:1 everywhere.
- **Type**: Instrument Serif (editorial display) + Geist (UI) + Geist Mono (all money, tabular figures)
- **Spacing**: 4-pt scale; 128px section rhythm on the landing page, tighter rhythm in the app
- Photography was generated in Figma; see `client/scripts/fetch-images.mjs`

## Data model
```
users ──< group_members >── groups
  │                           ├──< expenses ──< expense_splits >── users
  │                           └──< settlements (from_user → to_user)
```
Money is stored as `BIGINT` minor units (paisa). Each person's balance is:
`net = paid − own shares + payments sent − payments received`.

## Run locally
```bash
# API
cd server && cp .env.example .env   # set DATABASE_URL + JWT_SECRET
npm install && npm run dev          # http://localhost:4000 (auto-migrates)
npm test                            # 16 tests (spins up an embedded Postgres)

# Web
cd client && cp .env.example .env   # VITE_API_URL=http://localhost:4000
npm install && npm run dev          # http://localhost:5173
```

## API
```
POST /api/auth/register | /login | /demo     GET /api/auth/me
GET|POST /api/groups                          GET /api/groups/invite/:code   POST /api/groups/join/:code
GET|PATCH|DELETE /api/groups/:id              POST /api/groups/:id/invite/reset
POST /api/groups/:id/members                  DELETE /api/groups/:id/members/:userId
GET|POST /api/groups/:id/expenses             PUT|DELETE /api/groups/:id/expenses/:expenseId
GET /api/groups/:id/balances                  GET /api/groups/:id/activity
GET|POST /api/groups/:id/settlements          DELETE /api/groups/:id/settlements/:settlementId
```

## Deployment
**Live:** https://evenly-splitter.vercel.app → API `https://cpaipsegvinbgdwcpbgp.supabase.co/functions/v1/evenly-api`

The API runs as a Supabase Edge Function, so it reaches the database through Supabase's built-in
`SUPABASE_DB_URL`: no database password is configured anywhere. `server/src` is the single source of
truth; `supabase/build-edge.sh` assembles `supabase/functions/evenly-api` from it plus a postgres.js adapter
(`supabase/edge-src`). Deploy with `supabase functions deploy evenly-api --no-verify-jwt` (the API checks its own JWTs).

The same code also runs on Node (Render/Vercel) when `DATABASE_URL` is set:
- **Render** (root `server`): build `npm install`, start `npm start`; env `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`
- **Vercel** (root `client`): framework Vite; env `VITE_API_URL=https://<render-service>.onrender.com`
- Free Render instances sleep after 15 minutes idle. The frontend pings `/api/health` on load to wake the API early.
