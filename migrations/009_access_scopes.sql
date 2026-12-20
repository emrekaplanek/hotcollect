ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS community_reason text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS garage_follows_target ON hotcollect.garage_follows(target) WHERE active;
INSERT INTO hotcollect.schema_versions(version) VALUES(9) ON CONFLICT DO NOTHING;
