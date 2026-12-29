-- Mobile app sign-in: one-time codes and revocable sessions. Web cookie sessions are unchanged.
-- Only SHA-256 hashes of codes and tokens are stored; the identity ticket is encrypted by Data Protection.
CREATE TABLE IF NOT EXISTS hotcollect.mobile_auth_codes (
  code_hash bytea PRIMARY KEY,
  challenge text NOT NULL,
  ticket bytea NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS hotcollect.mobile_sessions (
  token_hash bytea PRIMARY KEY,
  user_id text NOT NULL,
  ticket bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mobile_sessions_user ON hotcollect.mobile_sessions(user_id);
INSERT INTO hotcollect.schema_versions(version) VALUES(17) ON CONFLICT DO NOTHING;
