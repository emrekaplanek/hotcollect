ALTER TABLE hotcollect.garages ADD COLUMN IF NOT EXISTS notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;
INSERT INTO hotcollect.schema_versions(version) VALUES(11) ON CONFLICT DO NOTHING;
