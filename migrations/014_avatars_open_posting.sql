-- Google profile photo URL (lh3.googleusercontent.com only) for community avatars.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS picture_url text CHECK(picture_url IS NULL OR picture_url LIKE 'https://lh3.googleusercontent.com/%');
INSERT INTO hotcollect.schema_versions(version) VALUES(14) ON CONFLICT DO NOTHING;
