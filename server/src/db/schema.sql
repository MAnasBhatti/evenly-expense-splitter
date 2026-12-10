-- Evenly — expense splitter schema
-- All money is stored as BIGINT in minor units (paisa / cents). Never floats.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  is_demo       BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS groups (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  emoji       TEXT NOT NULL DEFAULT '🏠',
  currency    CHAR(3) NOT NULL DEFAULT 'PKR',
  invite_code TEXT UNIQUE NOT NULL,
  created_by  INT REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id  INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS expenses (
  id           SERIAL PRIMARY KEY,
  group_id     INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  description  TEXT NOT NULL,
  category     TEXT NOT NULL DEFAULT 'other',
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  paid_by      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  split_type   TEXT NOT NULL CHECK (split_type IN ('equal','exact','percent')),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by   INT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id  INT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  share_minor BIGINT NOT NULL CHECK (share_minor >= 0),
  input_value NUMERIC(12,2),          -- what the user typed (exact amount or percent), for editing
  PRIMARY KEY (expense_id, user_id)
);

CREATE TABLE IF NOT EXISTS settlements (
  id           SERIAL PRIMARY KEY,
  group_id     INT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_user    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user      INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  note         TEXT,
  created_by   INT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_user <> to_user)
);

CREATE INDEX IF NOT EXISTS idx_expenses_group      ON expenses(group_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_splits_user         ON expense_splits(user_id);
CREATE INDEX IF NOT EXISTS idx_settlements_group   ON settlements(group_id);
CREATE INDEX IF NOT EXISTS idx_members_user        ON group_members(user_id);

-- Supabase exposes the public schema through its REST API. Enabling RLS with no
-- policies blocks that path entirely; the API server connects as the table owner.
ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups         ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses       ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements    ENABLE ROW LEVEL SECURITY;
