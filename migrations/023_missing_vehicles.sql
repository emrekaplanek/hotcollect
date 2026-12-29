-- Cars a member could not find in the catalog, reported with photos and decided by an administrator. Additive: no existing row is lost.
CREATE TABLE IF NOT EXISTS hotcollect.missing_vehicles(
 id uuid PRIMARY KEY,
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 packaging text NOT NULL CHECK (packaging IN ('Carded','Loose','Unknown')),
 sku text NOT NULL DEFAULT '',
 model_name text NOT NULL DEFAULT '',
 note text NOT NULL DEFAULT '',
 -- May the member's photos be published in the catalog? Without it only the administrator's own photos can be.
 share_consent boolean NOT NULL DEFAULT false,
 client text NOT NULL CHECK (client IN ('web','ios','android')),
 app_version text NOT NULL DEFAULT '',
 status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open','Approved','Matched','Rejected')),
 -- Gemini's proposal. Written only after an administrator asked for it.
 suggestion jsonb,
 evaluating_at timestamptz,
 variant_id uuid REFERENCES public.catalog_variants(variant_id) ON DELETE RESTRICT,
 reviewed_by text,
 reviewed_at timestamptz,
 reason text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS missing_vehicles_status ON hotcollect.missing_vehicles(status,created_at,id);
CREATE INDEX IF NOT EXISTS missing_vehicles_user ON hotcollect.missing_vehicles(user_id,created_at);

-- Removed as soon as the report is decided; chosen ones are copied to hotcollect.photos first.
CREATE TABLE IF NOT EXISTS hotcollect.missing_vehicle_photos(
 id uuid PRIMARY KEY,
 report_id uuid NOT NULL REFERENCES hotcollect.missing_vehicles(id) ON DELETE CASCADE,
 added_by text NOT NULL,
 from_member boolean NOT NULL,
 bytes bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS missing_vehicle_photos_report ON hotcollect.missing_vehicle_photos(report_id,created_at,id);

-- One row per Gemini request, for the daily limit. Only added to.
CREATE TABLE IF NOT EXISTS hotcollect.missing_vehicle_evaluations(
 id uuid PRIMARY KEY,
 report_id uuid NOT NULL,
 admin_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS missing_vehicle_evaluations_time ON hotcollect.missing_vehicle_evaluations(created_at);

-- 'Gallery': further published photos of a variant, next to the single 'Approved' cover.
ALTER TABLE hotcollect.photos DROP CONSTRAINT IF EXISTS photos_status_check;
ALTER TABLE hotcollect.photos ADD CONSTRAINT photos_status_check
 CHECK(status IN ('Private','Pending','Processing','Approved','Rejected','Inconclusive','Failed','Removed','Replaced','Gallery'));
CREATE INDEX IF NOT EXISTS photos_gallery ON hotcollect.photos(variant_id,created_at,id) WHERE status='Gallery' AND consent;

-- Same function as in 022 plus the lines for the new tables.
CREATE OR REPLACE FUNCTION hotcollect.erase_account(account_id text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE
 account hotcollect.users%ROWTYPE; keep boolean; heir text;
BEGIN
 SELECT * INTO account FROM hotcollect.users WHERE id=account_id FOR UPDATE;
 IF NOT FOUND OR account.account_status='Deleted' THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM hotcollect.owner_identity WHERE user_id=account_id) THEN RAISE EXCEPTION 'The founder account cannot be erased'; END IF;
 keep := account.account_status<>'Active' OR account.community_restricted;
 heir := CASE WHEN keep THEN account_id ELSE 'deleted:'||gen_random_uuid() END;
 IF NOT keep THEN INSERT INTO hotcollect.users(id,display_name,account_status) VALUES(heir,'Silinmiş kullanıcı','Deleted'); END IF;

 DELETE FROM hotcollect.web_sessions WHERE user_id=account_id;
 DELETE FROM hotcollect.mobile_sessions WHERE user_id=account_id;
 DELETE FROM hotcollect.apple_tokens WHERE user_id=account_id;

 -- Community: own text and photos go, the placeholders keep other people's replies readable.
 DELETE FROM hotcollect.community_notices WHERE user_id=account_id OR garage_user=account_id OR content_id IN(SELECT id FROM hotcollect.community_content WHERE author=account_id);
 DELETE FROM hotcollect.community_events WHERE user_id=account_id;
 DELETE FROM hotcollect.community_blocks WHERE actor=account_id OR target=account_id;
 DELETE FROM hotcollect.garage_votes WHERE actor=account_id OR target=account_id;
 DELETE FROM hotcollect.garage_follows WHERE actor=account_id OR target=account_id;
 DELETE FROM hotcollect.content_likes WHERE user_id=account_id;
 DELETE FROM hotcollect.content_appeals WHERE user_id=account_id;
 DELETE FROM hotcollect.community_reports WHERE actor=account_id;
 DELETE FROM hotcollect.content_media WHERE content_id IN(SELECT id FROM hotcollect.community_content WHERE author=account_id);
 UPDATE hotcollect.community_history SET previous=NULL,reason='Silinen hesap verisi kaldırıldı' WHERE content_id IN(SELECT id FROM hotcollect.community_content WHERE author=account_id);
 UPDATE hotcollect.community_content SET author=heir,body='[Silindi]',title='',status='Removed',reason='',variant_id=NULL,space_id=NULL,list_id=NULL,version=version+1 WHERE author=account_id;
 UPDATE hotcollect.community_content SET garage_user=heir WHERE garage_user=account_id;
 DELETE FROM hotcollect.garage_addresses WHERE user_id=account_id;
 DELETE FROM hotcollect.garage_spaces WHERE user_id=account_id;
 DELETE FROM hotcollect.garages WHERE user_id=account_id;

 -- Collection, photos, scans and requests.
 DELETE FROM hotcollect.photo_rewards WHERE user_id=account_id;
 DELETE FROM hotcollect.photo_reports WHERE user_id=account_id OR photo_id IN(SELECT id FROM hotcollect.photos WHERE user_id=account_id);
 DELETE FROM hotcollect.photos WHERE user_id=account_id;
 DELETE FROM hotcollect.collection_items WHERE user_id=account_id;
 DELETE FROM hotcollect.lists WHERE user_id=account_id;
 DELETE FROM hotcollect.notifications WHERE user_id=account_id;
 UPDATE hotcollect.notifications SET request_id=NULL WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=account_id);
 UPDATE hotcollect.verifications SET related_id=NULL WHERE related_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=account_id);
 DELETE FROM hotcollect.verification_history WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=account_id);
 DELETE FROM hotcollect.verification_analyses WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=account_id) OR analysis_id IN(SELECT id FROM hotcollect.analyses WHERE user_id=account_id);
 DELETE FROM hotcollect.verifications WHERE user_id=account_id;
 DELETE FROM hotcollect.analyses WHERE user_id=account_id;
 DELETE FROM hotcollect.ai_usage WHERE user_id=account_id;
 DELETE FROM hotcollect.usage_days WHERE user_id=account_id;
 DELETE FROM hotcollect.subscriptions WHERE user_id=account_id;
 DELETE FROM hotcollect.catalog_change_requests WHERE user_id=account_id;
 DELETE FROM hotcollect.account_appeals WHERE user_id=account_id;
 DELETE FROM hotcollect.problem_reports WHERE user_id=account_id;
 DELETE FROM hotcollect.missing_vehicles WHERE user_id=account_id;

 IF EXISTS(SELECT 1 FROM hotcollect.admin_grants WHERE user_id=account_id) THEN
  INSERT INTO hotcollect.erased_admins(user_hash) VALUES(sha256(convert_to(account_id,'UTF8'))) ON CONFLICT DO NOTHING;
  DELETE FROM hotcollect.admin_grants WHERE user_id=account_id;
 END IF;

 IF keep THEN
  UPDATE hotcollect.users SET account_status='Deleted',display_name='Silinmiş kullanıcı',verified_email=NULL,picture_url=NULL,restricted_until=NULL,
   status_reason='Hesap kısıtlıyken kendi isteğinle silindi.',community_restricted=true,community_until=NULL,community_reason='',access_version=access_version+1 WHERE id=account_id;
 ELSE
  -- Records that must stay keep their meaning without the provider identity.
  UPDATE hotcollect.access_history SET actor_id=heir WHERE actor_id=account_id;
  UPDATE hotcollect.access_history SET target_id=heir WHERE target_id=account_id;
  UPDATE hotcollect.audit SET admin_id=heir WHERE admin_id=account_id;
  UPDATE hotcollect.community_history SET actor=heir WHERE actor=account_id;
  UPDATE hotcollect.verification_history SET actor=heir WHERE actor=account_id;
  UPDATE hotcollect.account_appeals SET reviewed_by=heir WHERE reviewed_by=account_id;
  UPDATE hotcollect.content_appeals SET reviewed_by=heir WHERE reviewed_by=account_id;
  UPDATE hotcollect.catalog_change_requests SET reviewed_by=heir WHERE reviewed_by=account_id;
  UPDATE hotcollect.problem_reports SET reviewed_by=heir WHERE reviewed_by=account_id;
  UPDATE hotcollect.missing_vehicles SET reviewed_by=heir WHERE reviewed_by=account_id;
  UPDATE hotcollect.missing_vehicle_photos SET added_by=heir WHERE added_by=account_id;
  UPDATE hotcollect.missing_vehicle_evaluations SET admin_id=heir WHERE admin_id=account_id;
  UPDATE hotcollect.subscriptions SET granted_by=heir WHERE granted_by=account_id;
  UPDATE hotcollect.app_settings SET updated_by=heir WHERE updated_by=account_id;
  UPDATE hotcollect.catalog_corrections SET updated_by=heir WHERE updated_by=account_id;
  UPDATE hotcollect.catalog_provenance SET created_by=heir WHERE created_by=account_id;
  UPDATE hotcollect.admin_grants SET added_by=heir WHERE added_by=account_id;
  UPDATE hotcollect.admin_grants SET changed_by=heir WHERE changed_by=account_id;
  DELETE FROM hotcollect.users WHERE id=account_id;
 END IF;
 INSERT INTO hotcollect.access_history(id,actor_id,target_id,action,reason,before_value,after_value)
  VALUES(gen_random_uuid(),heir,heir,'account.self-deleted','Kullanıcı kendi hesabını sildi',jsonb_build_object('status',account.account_status),jsonb_build_object('status','Deleted'));
END $$;
REVOKE ALL ON FUNCTION hotcollect.erase_account(text) FROM PUBLIC;
INSERT INTO hotcollect.schema_versions(version) VALUES(23) ON CONFLICT DO NOTHING;
