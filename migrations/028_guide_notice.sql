-- Additive: when the web showed this account its one guide notice. NULL means not yet.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS guide_seen_at timestamptz;
-- Members who already finished the first sign-in step are not new; only later accounts get the notice.
UPDATE hotcollect.users u SET guide_seen_at=now() FROM hotcollect.garages g WHERE g.user_id=u.id AND NOT g.generated;
INSERT INTO hotcollect.schema_versions(version) VALUES(28) ON CONFLICT DO NOTHING;
