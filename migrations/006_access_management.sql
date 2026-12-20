-- Additive identity/access state. Provider identifiers remain private.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS public_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS verified_email text;
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS account_status text NOT NULL DEFAULT 'Active' CHECK(account_status IN ('Active','Suspended','Banned','Deleted'));
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS status_reason text NOT NULL DEFAULT '';
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS restricted_until timestamptz;
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS community_restricted boolean NOT NULL DEFAULT false;
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS community_until timestamptz;
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS access_version integer NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS users_public_id ON hotcollect.users(public_id);
CREATE INDEX IF NOT EXISTS users_status ON hotcollect.users(account_status,created_at);
CREATE TABLE IF NOT EXISTS hotcollect.owner_identity(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), user_id text NOT NULL UNIQUE REFERENCES hotcollect.users(id),
 pinned_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.admin_grants(
 user_id text PRIMARY KEY REFERENCES hotcollect.users(id), role text NOT NULL CHECK(role IN ('Admin','Moderator')),
 permissions text[] NOT NULL DEFAULT '{}', active boolean NOT NULL DEFAULT true,
 added_by text NOT NULL, added_at timestamptz NOT NULL DEFAULT now(),
 changed_by text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now(), reason text NOT NULL, version integer NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS hotcollect.access_history(
 id uuid PRIMARY KEY, actor_id text NOT NULL, target_id text NOT NULL, action text NOT NULL,
 reason text NOT NULL, before_value jsonb, after_value jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS access_history_target ON hotcollect.access_history(target_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS hotcollect.account_appeals(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id), message text NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Resolved')), resolution text, reviewed_by text,
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_account_appeal ON hotcollect.account_appeals(user_id) WHERE status='Pending';
INSERT INTO hotcollect.schema_versions(version) VALUES(6) ON CONFLICT DO NOTHING;
