-- Additive: catalogue IDs and stored user content are unchanged.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS locale text;
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS locale_version integer NOT NULL DEFAULT 0;
ALTER TABLE hotcollect.users ADD CONSTRAINT users_locale_supported CHECK (locale IS NULL OR locale IN ('tr-TR','en-US'));
CREATE TABLE hotcollect.localized_content (
 kind text NOT NULL CHECK(kind IN ('color','vehicle-type','notification')),
 key text NOT NULL CHECK(length(key) BETWEEN 1 AND 160),
 culture text NOT NULL CHECK(culture IN ('tr-TR','en-US')),
 title text NOT NULL DEFAULT '', description text NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text REFERENCES hotcollect.users(id) ON DELETE SET NULL,
 PRIMARY KEY(kind,key,culture)
);
INSERT INTO hotcollect.schema_versions(version) VALUES(27) ON CONFLICT DO NOTHING;
