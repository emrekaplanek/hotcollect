-- Profile cover photos: one of the built-in covers (client/public/covers/{key}.jpg).
-- The volatile default gives every existing and new profile a random cover.
ALTER TABLE hotcollect.garages ADD COLUMN IF NOT EXISTS cover text NOT NULL
  DEFAULT (ARRAY['jdm','american-muscle','supercar','ralli','off-road','formula','le-mans','hot-rod','lowrider'])[1+floor(random()*9)::int];
DO $$ BEGIN
  ALTER TABLE hotcollect.garages ADD CONSTRAINT garages_cover_known CHECK (cover IN ('jdm','american-muscle','supercar','ralli','off-road','formula','le-mans','hot-rod','lowrider'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
INSERT INTO hotcollect.schema_versions(version) VALUES(16) ON CONFLICT DO NOTHING;
