-- Additive reward ledger. Existing catalog and user data remain unchanged.
CREATE TABLE IF NOT EXISTS hotcollect.photo_rewards(
 photo_id uuid PRIMARY KEY REFERENCES hotcollect.photos(id) ON DELETE RESTRICT,
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 variant_id uuid NOT NULL REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 image_hash text NOT NULL,
 points integer NOT NULL DEFAULT 1 CHECK(points=1),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,variant_id), UNIQUE(user_id,image_hash));
CREATE INDEX IF NOT EXISTS photo_rewards_user ON hotcollect.photo_rewards(user_id);
CREATE INDEX IF NOT EXISTS photos_pending ON hotcollect.photos(created_at,id) WHERE status='Pending' AND consent;
INSERT INTO hotcollect.schema_versions(version) VALUES(2) ON CONFLICT DO NOTHING;
