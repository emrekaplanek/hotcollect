-- Google display name, kept so admins can see who added or reported a photo.
-- Filled on the user's next signed-in request; older rows stay NULL until then.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS display_name text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_display_name_length') THEN
    ALTER TABLE hotcollect.users ADD CONSTRAINT users_display_name_length CHECK (display_name IS NULL OR length(display_name) BETWEEN 1 AND 120);
  END IF;
END $$;
INSERT INTO hotcollect.schema_versions(version) VALUES(4) ON CONFLICT DO NOTHING;
