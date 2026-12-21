-- Profile sections the owner chooses to show: whole collection (opt-in) and shared lists.
ALTER TABLE hotcollect.garages ADD COLUMN IF NOT EXISTS show_collection boolean NOT NULL DEFAULT false;
ALTER TABLE hotcollect.garages ADD COLUMN IF NOT EXISTS show_lists boolean NOT NULL DEFAULT true;
INSERT INTO hotcollect.schema_versions(version) VALUES(15) ON CONFLICT DO NOTHING;
