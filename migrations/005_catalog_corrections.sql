-- User-suggested catalog fixes. public.catalog_variants stays HotMigrator's own data:
-- approved fixes live in hotcollect.catalog_corrections and are laid over it by the
-- hotcollect.catalog_effective view, so a re-import never loses them and they can be undone.
CREATE TABLE IF NOT EXISTS hotcollect.catalog_change_requests(
 id uuid PRIMARY KEY,
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 variant_id uuid NOT NULL REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 changes jsonb NOT NULL CHECK (jsonb_typeof(changes) = 'object'),
 note text NOT NULL DEFAULT '' CHECK (length(note) <= 1000),
 status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','Approved','Rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by text,
 reviewed_at timestamptz,
 review_reason text
);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_change_per_user_variant ON hotcollect.catalog_change_requests(user_id, variant_id) WHERE status = 'Pending';
CREATE INDEX IF NOT EXISTS catalog_change_requests_status ON hotcollect.catalog_change_requests(status, created_at);
CREATE TABLE IF NOT EXISTS hotcollect.catalog_corrections(
 variant_id uuid PRIMARY KEY REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 patch jsonb NOT NULL CHECK (jsonb_typeof(patch) = 'object'),
 updated_by text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE VIEW hotcollect.catalog_effective AS
 SELECT v.variant_id, v.source_repository, v.source_path, v.source_id, v.source_commit, v.source_url,
        v.catalog || coalesce(c.patch, '{}'::jsonb) AS catalog, v.source_tracking, v.imported_at
 FROM public.catalog_variants v LEFT JOIN hotcollect.catalog_corrections c USING (variant_id);
INSERT INTO hotcollect.schema_versions(version) VALUES(5) ON CONFLICT DO NOTHING;
