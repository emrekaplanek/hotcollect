-- Server-side record of every signed-in device, so a session can be ended from another device.
-- Web cookies without a matching row are no longer accepted; those browsers sign in once more.
-- Only the SHA-256 hash of the cookie's session key is stored. No IP address or full user agent is kept.
CREATE TABLE IF NOT EXISTS hotcollect.web_sessions (
  token_hash bytea PRIMARY KEY,
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  device text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS web_sessions_user ON hotcollect.web_sessions(user_id);
ALTER TABLE hotcollect.mobile_sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE hotcollect.mobile_sessions ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS mobile_sessions_id ON hotcollect.mobile_sessions(id);
INSERT INTO hotcollect.schema_versions(version) VALUES(18) ON CONFLICT DO NOTHING;
