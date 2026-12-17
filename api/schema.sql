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
  note           TEXT
);
CREATE INDEX IF NOT EXISTS requests_user_time ON requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS requests_time ON requests (created_at);
