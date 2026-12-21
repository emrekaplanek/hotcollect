-- User-requested default: new/unconfigured garages are discoverable.
-- Explicit existing private choices and all private list/photo/financial settings are preserved.
ALTER TABLE hotcollect.garages ALTER COLUMN public SET DEFAULT true;
ALTER TABLE hotcollect.garages ADD COLUMN IF NOT EXISTS generated boolean NOT NULL DEFAULT false;
INSERT INTO hotcollect.garages(user_id,username,slug,display_name,name,public,version,generated,published_at)
 SELECT id,'hc-'||replace(public_id::text,'-',''),'hc-'||replace(public_id::text,'-',''),
 'Koleksiyoncu '||upper(left(public_id::text,4)),'Mini Garajım',true,0,true,now()
 FROM hotcollect.users WHERE account_status='Active' ON CONFLICT(user_id) DO NOTHING;
INSERT INTO hotcollect.garage_addresses(kind,address,user_id)
 SELECT 'u',username,user_id FROM hotcollect.garages ON CONFLICT DO NOTHING;
INSERT INTO hotcollect.garage_addresses(kind,address,user_id)
 SELECT 'garaj',slug,user_id FROM hotcollect.garages ON CONFLICT DO NOTHING;
ALTER TABLE hotcollect.community_notices ADD COLUMN IF NOT EXISTS content_id uuid REFERENCES hotcollect.community_content(id);
ALTER TABLE hotcollect.community_notices ADD COLUMN IF NOT EXISTS garage_user text REFERENCES hotcollect.users(id);
ALTER TABLE hotcollect.community_notices ADD COLUMN IF NOT EXISTS list_id uuid REFERENCES hotcollect.lists(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS community_notices_user_date ON hotcollect.community_notices(user_id,created_at DESC,id);
INSERT INTO hotcollect.schema_versions(version) VALUES(10) ON CONFLICT DO NOTHING;
