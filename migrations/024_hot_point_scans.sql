-- A Standard member without AI scans left may pay one Hot Point per scan. Additive: no existing row changes.
-- The row belongs to the scan: a failed scan (ai_refunds) gives the point back, and deleting the account removes both.
CREATE TABLE IF NOT EXISTS hotcollect.ai_point_spends(
 usage_id uuid PRIMARY KEY REFERENCES hotcollect.ai_usage(id) ON DELETE CASCADE,
 points integer NOT NULL DEFAULT 1 CHECK (points > 0),
 created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO hotcollect.schema_versions(version) VALUES(24) ON CONFLICT DO NOTHING;
