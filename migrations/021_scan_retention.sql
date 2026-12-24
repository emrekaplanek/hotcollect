-- Scans are kept for 30 days and administrators with the ScansRead permission may review them. Additive.
-- Lists read the stored number instead of loading every photo.
ALTER TABLE hotcollect.analyses ADD COLUMN IF NOT EXISTS photo_count integer GENERATED ALWAYS AS (jsonb_array_length(photos)) STORED;
-- Scans made before people were told about the review stay closed to administrators; new rows are open.
ALTER TABLE hotcollect.analyses ADD COLUMN IF NOT EXISTS admin_visible boolean NOT NULL DEFAULT false;
ALTER TABLE hotcollect.analyses ALTER COLUMN admin_visible SET DEFAULT true;
CREATE INDEX IF NOT EXISTS analyses_created ON hotcollect.analyses(created_at);
INSERT INTO hotcollect.schema_versions(version) VALUES(21) ON CONFLICT DO NOTHING;
