-- Private by default. Public identities never expose OAuth subjects.
CREATE TABLE IF NOT EXISTS hotcollect.garages(
 user_id text PRIMARY KEY REFERENCES hotcollect.users(id),
 username text NOT NULL UNIQUE CHECK(username ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
 slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
 display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80), bio text NOT NULL DEFAULT '' CHECK(length(bio)<=500), tags text NOT NULL DEFAULT '' CHECK(length(tags)<=160),
 public boolean NOT NULL DEFAULT false, show_counts boolean NOT NULL DEFAULT false, show_rarity boolean NOT NULL DEFAULT false,
 show_spending boolean NOT NULL DEFAULT false, rank_spending boolean NOT NULL DEFAULT false, share_activity boolean NOT NULL DEFAULT false,
 comments_enabled boolean NOT NULL DEFAULT false, social_notifications boolean NOT NULL DEFAULT true,
 featured uuid[] NOT NULL DEFAULT '{}', version integer NOT NULL DEFAULT 1,
 published_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(), CHECK(cardinality(featured)<=6), CHECK(NOT rank_spending OR show_spending));
CREATE TABLE IF NOT EXISTS hotcollect.garage_addresses(kind text NOT NULL CHECK(kind IN ('u','garaj')),address text NOT NULL,user_id text NOT NULL REFERENCES hotcollect.users(id),PRIMARY KEY(kind,address));
CREATE TABLE IF NOT EXISTS hotcollect.garage_votes(actor text NOT NULL REFERENCES hotcollect.users(id),target text NOT NULL REFERENCES hotcollect.users(id),active boolean NOT NULL DEFAULT true,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor,target),CHECK(actor<>target));
CREATE INDEX IF NOT EXISTS garage_votes_target ON hotcollect.garage_votes(target,first_at) WHERE active;
CREATE TABLE IF NOT EXISTS hotcollect.garage_follows(actor text NOT NULL REFERENCES hotcollect.users(id),target text NOT NULL REFERENCES hotcollect.users(id),active boolean NOT NULL DEFAULT true,first_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor,target),CHECK(actor<>target));
CREATE TABLE IF NOT EXISTS hotcollect.community_blocks(actor text NOT NULL REFERENCES hotcollect.users(id),target text NOT NULL REFERENCES hotcollect.users(id),PRIMARY KEY(actor,target),CHECK(actor<>target));
CREATE TABLE IF NOT EXISTS hotcollect.community_events(id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES hotcollect.users(id),kind text NOT NULL,variant_id uuid REFERENCES public.catalog_variants(variant_id),list_id uuid REFERENCES hotcollect.lists(id) ON DELETE CASCADE,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS community_events_date ON hotcollect.community_events(created_at DESC,id);
CREATE TABLE IF NOT EXISTS hotcollect.public_lists(list_id uuid PRIMARY KEY REFERENCES hotcollect.lists(id) ON DELETE CASCADE,public boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS hotcollect.community_categories(id uuid PRIMARY KEY,name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),admin_only boolean NOT NULL DEFAULT false,archived boolean NOT NULL DEFAULT false,position integer NOT NULL DEFAULT 0);
INSERT INTO hotcollect.community_categories(id,name,admin_only,position) VALUES
 ('00000000-0000-0000-0000-000000000101','Duyurular ve Kurallar',true,0),
 ('00000000-0000-0000-0000-000000000102','Koleksiyon Vitrini',false,1),
 ('00000000-0000-0000-0000-000000000103','Araç Tanıma Yardımı',false,2),
 ('00000000-0000-0000-0000-000000000104','Seri Rehberleri',false,3),
 ('00000000-0000-0000-0000-000000000105','Genel Sohbet',false,4) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS hotcollect.community_content(
 id uuid PRIMARY KEY,author text NOT NULL REFERENCES hotcollect.users(id),kind text NOT NULL CHECK(kind IN ('Topic','Comment','Reply')),
 garage_user text REFERENCES hotcollect.users(id),category_id uuid REFERENCES hotcollect.community_categories(id),parent_id uuid REFERENCES hotcollect.community_content(id),
 title text NOT NULL DEFAULT '',body text NOT NULL CHECK(length(body) BETWEEN 1 AND 3000),
 status text NOT NULL DEFAULT 'PendingReview' CHECK(status IN ('PendingReview','Published','Rejected','Removed')),
 reason text NOT NULL DEFAULT '',version integer NOT NULL DEFAULT 1,hidden boolean NOT NULL DEFAULT false,locked boolean NOT NULL DEFAULT false,pinned boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS community_content_queue ON hotcollect.community_content(status,created_at,id);
CREATE INDEX IF NOT EXISTS community_content_garage ON hotcollect.community_content(garage_user,created_at,id);
CREATE TABLE IF NOT EXISTS hotcollect.community_reports(id uuid PRIMARY KEY,content_id uuid NOT NULL REFERENCES hotcollect.community_content(id),actor text NOT NULL REFERENCES hotcollect.users(id),reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 1000),resolved boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(content_id,actor));
CREATE TABLE IF NOT EXISTS hotcollect.community_history(id uuid PRIMARY KEY,content_id uuid NOT NULL REFERENCES hotcollect.community_content(id),actor text NOT NULL,version integer NOT NULL,action text NOT NULL,reason text NOT NULL,previous jsonb,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hotcollect.community_notices(id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES hotcollect.users(id),kind text NOT NULL,target uuid NOT NULL,message text NOT NULL,read_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,kind,target));
INSERT INTO hotcollect.schema_versions(version) VALUES(7) ON CONFLICT DO NOTHING;
