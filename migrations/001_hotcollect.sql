-- Additive migration. public.catalog_variants is owned by HotMigrator.
CREATE SCHEMA IF NOT EXISTS hotcollect;
CREATE TABLE IF NOT EXISTS hotcollect.schema_versions(version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.users(id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
-- Model identities are curated explicitly; do not group source variants by SKU/title.
CREATE TABLE IF NOT EXISTS hotcollect.vehicle_models(id uuid PRIMARY KEY,brand text,model_name text NOT NULL,vehicle_type text,source_url text NOT NULL);
CREATE TABLE IF NOT EXISTS hotcollect.model_variants(variant_id uuid PRIMARY KEY REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,model_id uuid NOT NULL REFERENCES hotcollect.vehicle_models(id) ON DELETE RESTRICT);
CREATE TABLE IF NOT EXISTS hotcollect.catalog_provenance(variant_id uuid PRIMARY KEY REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,created_by text NOT NULL,verification_status text NOT NULL,evidence text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.collection_items(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id),
 variant_id uuid NOT NULL REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,variant_id));
CREATE TABLE IF NOT EXISTS hotcollect.instances(
 id uuid PRIMARY KEY, item_id uuid NOT NULL REFERENCES hotcollect.collection_items(id) ON DELETE CASCADE,
 condition text NOT NULL CHECK(condition IN ('Mint','Good','Worn','Unknown')),
 packaging text NOT NULL CHECK(packaging IN ('Carded','Loose','Unknown')),
 purchase_price numeric(14,2) CHECK(purchase_price>=0), currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 purchase_date date, notes text NOT NULL DEFAULT '' CHECK(length(notes)<=4000),
 created_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS instances_item ON hotcollect.instances(item_id);
CREATE TABLE IF NOT EXISTS hotcollect.lists(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id), name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=1000), kind text,
 UNIQUE(user_id,kind));
CREATE INDEX IF NOT EXISTS lists_user ON hotcollect.lists(user_id);
CREATE TABLE IF NOT EXISTS hotcollect.list_items(
 list_id uuid NOT NULL REFERENCES hotcollect.lists(id) ON DELETE CASCADE,
 variant_id uuid NOT NULL REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(list_id,variant_id));
CREATE TABLE IF NOT EXISTS hotcollect.photos(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id),
 variant_id uuid NOT NULL REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 instance_id uuid REFERENCES hotcollect.instances(id) ON DELETE CASCADE,
 list_id uuid REFERENCES hotcollect.lists(id) ON DELETE CASCADE,
 bytes bytea NOT NULL, consent boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'Private' CHECK(status IN ('Private','Pending','Processing','Approved','Rejected','Inconclusive','Failed','Removed')),
 moderation jsonb, source text NOT NULL DEFAULT 'user', consent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), processing_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_photo ON hotcollect.photos(variant_id) WHERE status IN ('Pending','Processing','Approved');
CREATE INDEX IF NOT EXISTS photos_owner ON hotcollect.photos(user_id);
CREATE TABLE IF NOT EXISTS hotcollect.photo_reports(
 id uuid PRIMARY KEY, photo_id uuid NOT NULL REFERENCES hotcollect.photos(id), user_id text NOT NULL REFERENCES hotcollect.users(id),
 reason text NOT NULL, notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(photo_id,user_id));
CREATE TABLE IF NOT EXISTS hotcollect.analyses(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id), request_hash text NOT NULL,
 scan_type text NOT NULL CHECK(scan_type IN ('Carded','Loose')), status text NOT NULL DEFAULT 'Processing',
 result jsonb, photos jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,request_hash));
CREATE INDEX IF NOT EXISTS analyses_user_date ON hotcollect.analyses(user_id,created_at);
CREATE TABLE IF NOT EXISTS hotcollect.ai_usage(id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES hotcollect.users(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ai_usage_user_date ON hotcollect.ai_usage(user_id,created_at);
CREATE TABLE IF NOT EXISTS hotcollect.verifications(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id), analysis_id uuid NOT NULL REFERENCES hotcollect.analyses(id),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=4000),
 status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','InReview','AdditionalInformationRequired','Approved','Rejected','Resolved')),
 admin_notes text NOT NULL DEFAULT '', variant_id uuid REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 related_id uuid REFERENCES hotcollect.verifications(id), version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,analysis_id));
CREATE INDEX IF NOT EXISTS verification_queue ON hotcollect.verifications(status,created_at);
CREATE TABLE IF NOT EXISTS hotcollect.verification_analyses(request_id uuid NOT NULL REFERENCES hotcollect.verifications(id),analysis_id uuid NOT NULL REFERENCES hotcollect.analyses(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(request_id,analysis_id));
CREATE UNIQUE INDEX IF NOT EXISTS verification_analysis_unique ON hotcollect.verification_analyses(analysis_id);
CREATE TABLE IF NOT EXISTS hotcollect.verification_history(
 id uuid PRIMARY KEY, request_id uuid NOT NULL REFERENCES hotcollect.verifications(id), actor text NOT NULL,
 status text NOT NULL, notes text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.notifications(
 id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES hotcollect.users(id), request_id uuid REFERENCES hotcollect.verifications(id),
 message text NOT NULL, variant_id uuid REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS notifications_user ON hotcollect.notifications(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS hotcollect.audit(
 id uuid PRIMARY KEY, admin_id text NOT NULL, action text NOT NULL, record_id uuid NOT NULL,
 reason text NOT NULL, before_value jsonb, after_value jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.series_scopes(
 id uuid PRIMARY KEY, name text NOT NULL, release_year integer NOT NULL, segment text NOT NULL,
 completeness_verified boolean NOT NULL DEFAULT false, evidence text NOT NULL,
 UNIQUE(name,release_year,segment));
-- Non-destructive expression indexes on the existing catalog.
CREATE INDEX IF NOT EXISTS hc_catalog_sku ON public.catalog_variants((catalog->>'sku'));
CREATE INDEX IF NOT EXISTS hc_catalog_year ON public.catalog_variants((catalog->>'release_year'));
CREATE INDEX IF NOT EXISTS hc_catalog_brand ON public.catalog_variants((catalog->>'oem'));
CREATE INDEX IF NOT EXISTS hc_catalog_series ON public.catalog_variants((catalog->>'series_name'));
INSERT INTO hotcollect.schema_versions(version) VALUES(1) ON CONFLICT DO NOTHING;
