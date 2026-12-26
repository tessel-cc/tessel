-- Tessel API gateway: D1 (SQLite) schema.
-- Apply with: npx wrangler d1 execute tessel-api --remote --file=schema.sql
-- Times are UTC, ISO 8601 (2026-12-17T21:11:55Z).

CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,          -- Privy user id, did:privy:…
  created_at TEXT NOT NULL
);

-- Tessel API keys. Only a SHA-256 hash of each key is stored.
CREATE TABLE IF NOT EXISTS api_keys (
  id           TEXT PRIMARY KEY,        -- key_…
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  hint         TEXT NOT NULL,           -- tsl_…abcd
  hash         TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at   TEXT
);
CREATE INDEX IF NOT EXISTS api_keys_user ON api_keys (user_id);

-- The user's own provider keys, sealed with AES-256-GCM (see src/vault.js).
CREATE TABLE IF NOT EXISTS provider_keys (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider   TEXT NOT NULL,             -- models.dev provider id, e.g. deepinfra
  secret     TEXT NOT NULL,             -- v1.<base64 of iv + ciphertext>
  hint       TEXT NOT NULL,             -- last four characters
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, provider)
);

-- One row per request: the receipt. No prompt or reply text is stored.
-- Rows older than 30 days are deleted by the daily cron trigger.
CREATE TABLE IF NOT EXISTS requests (
  id             TEXT PRIMARY KEY,      -- req_…, the receipt id
  user_id        TEXT NOT NULL,
  key_id         TEXT,                  -- null when sent from the console
  created_at     TEXT NOT NULL,
  model          TEXT NOT NULL,         -- Tessel model id, e.g. zai/glm-5.3
  provider       TEXT,                  -- provider that answered
  provider_model TEXT,                  -- the model id in that provider's API
  status         INTEGER NOT NULL,
  stream         INTEGER NOT NULL,
  tokens_in      INTEGER,
  tokens_out     INTEGER,
  tokens_cached  INTEGER,
  price_in       REAL,                  -- list prices used, USD per 1M tokens
  price_out      REAL,
  price_cache    REAL,
  cost_usd       REAL,                  -- worked out from the list prices
  ms             INTEGER,
  ttft_ms        INTEGER,
  attempts       TEXT,                  -- JSON: providers tried, status, time
  considered     TEXT,                  -- JSON: offers in route order
  market         TEXT,                  -- hash of the price data used
  note           TEXT,
  route          TEXT,                  -- price, speed, reliability or balanced
  protocol       TEXT                   -- openai, anthropic or gemini
);
CREATE INDEX IF NOT EXISTS requests_user_time ON requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_time ON requests (created_at);

-- Provider performance, measured from requests sent through Tessel, one row per
-- provider, model and UTC day. Counts and times only: no user, key, prompt or
-- reply. Used to route by speed and reliability; rows older than 30 days are
-- deleted by the daily cron trigger.
CREATE TABLE IF NOT EXISTS provider_stats (
  provider   TEXT NOT NULL,
  model      TEXT NOT NULL,             -- Tessel model id
  day        TEXT NOT NULL,             -- YYYY-MM-DD, UTC
  ok         INTEGER NOT NULL DEFAULT 0, -- attempts answered
  fails      INTEGER NOT NULL DEFAULT 0, -- attempts down, overloaded, rate-limited or timed out
  ttft_ms    INTEGER NOT NULL DEFAULT 0, -- sum of time to first token, streamed answers
  ttft_n     INTEGER NOT NULL DEFAULT 0,
  gen_ms     INTEGER NOT NULL DEFAULT 0, -- sum of generation time, answers with 8+ output tokens
  gen_tokens INTEGER NOT NULL DEFAULT 0, -- sum of output tokens in those answers
  PRIMARY KEY (provider, model, day)
);

-- Upgrading a database made before version 0.2.0:
--   ALTER TABLE requests ADD COLUMN route TEXT;
--   ALTER TABLE requests ADD COLUMN protocol TEXT;

-- Tessel Chat (the free chat on tessel.cc): counts only, no message text.
-- who is '*' for everyone together, 'v:' + a daily-salted hash of a visitor's
-- network address, or 'u:' + a hash of a signed-in user's id. Per-visitor rows
-- are deleted after two days and daily totals after 30, by the cron trigger.
CREATE TABLE IF NOT EXISTS free_chat_usage (
  day        TEXT NOT NULL,             -- YYYY-MM-DD, UTC
  who        TEXT NOT NULL,
  messages   INTEGER NOT NULL DEFAULT 0,
  tokens_in  INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_usd   REAL NOT NULL DEFAULT 0,   -- worked out from Anthropic's list prices
  PRIMARY KEY (day, who)
);
