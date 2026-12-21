-- Profiles keep their public identity/aliases; garages become selected showcases.
CREATE TABLE hotcollect.garage_spaces(
 id uuid PRIMARY KEY,user_id text NOT NULL REFERENCES hotcollect.users(id),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),description text NOT NULL DEFAULT '' CHECK(length(description)<=500),
 public boolean NOT NULL DEFAULT true,is_default boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX garage_spaces_default ON hotcollect.garage_spaces(user_id) WHERE is_default;
CREATE INDEX garage_spaces_owner ON hotcollect.garage_spaces(user_id,created_at,id);
CREATE TABLE hotcollect.garage_space_items(
 space_id uuid NOT NULL REFERENCES hotcollect.garage_spaces(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES hotcollect.collection_items(id) ON DELETE CASCADE,
 PRIMARY KEY(space_id,item_id));
CREATE INDEX garage_space_items_item ON hotcollect.garage_space_items(item_id);
INSERT INTO hotcollect.garage_spaces(id,user_id,name,is_default) SELECT gen_random_uuid(),id,'Garajım',true FROM hotcollect.users WHERE account_status='Active';
ALTER TABLE hotcollect.public_lists ADD COLUMN space_id uuid REFERENCES hotcollect.garage_spaces(id) ON DELETE SET NULL;
ALTER TABLE hotcollect.community_content ADD COLUMN post_type text NOT NULL DEFAULT 'Discussion' CHECK(post_type IN ('Discussion','Update','Vehicle','Showcase','Question','Guide'));
ALTER TABLE hotcollect.community_content ADD COLUMN variant_id uuid REFERENCES public.catalog_variants(variant_id);
ALTER TABLE hotcollect.community_content ADD COLUMN space_id uuid REFERENCES hotcollect.garage_spaces(id) ON DELETE SET NULL;
ALTER TABLE hotcollect.community_content ADD COLUMN list_id uuid REFERENCES hotcollect.lists(id) ON DELETE SET NULL;
CREATE TABLE hotcollect.content_media(content_id uuid PRIMARY KEY REFERENCES hotcollect.community_content(id),bytes bytea NOT NULL,consent_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE hotcollect.content_likes(content_id uuid NOT NULL REFERENCES hotcollect.community_content(id),user_id text NOT NULL REFERENCES hotcollect.users(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(content_id,user_id));
CREATE INDEX content_author_feed ON hotcollect.community_content(author,created_at DESC,id) WHERE status='Published' AND NOT hidden;
CREATE VIEW hotcollect.public_collection_items AS SELECT c.* FROM hotcollect.collection_items c WHERE EXISTS(SELECT 1 FROM hotcollect.garage_space_items si JOIN hotcollect.garage_spaces s ON s.id=si.space_id WHERE si.item_id=c.id AND s.user_id=c.user_id AND s.public);
INSERT INTO hotcollect.schema_versions(version) VALUES(12);
