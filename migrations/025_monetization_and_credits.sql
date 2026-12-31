-- Bonus scan credits, administrator Hot Points, personal scan limits and the settings of ads, analytics and privacy.
-- Additive: no balance, right or setting that exists today changes.

-- Append-only ledger for everything that is not already recorded elsewhere. Points earned with photos stay in
-- photo_rewards, points paid per scan in ai_point_spends; a mistake is corrected with a further row, never by editing.
CREATE TABLE IF NOT EXISTS hotcollect.balance_entries(
 id uuid PRIMARY KEY,
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 account text NOT NULL CHECK (account IN ('scan','point')),
 type text NOT NULL CHECK (type IN ('AdminGrant','AdminDeduction','AdminAdjustment','ScanConsumption','ScanRefund','HotPointConversion','RewardedAdReward','PromotionReward','Expiration')),
 amount integer NOT NULL CHECK (amount <> 0),
 balance_before integer NOT NULL CHECK (balance_before >= 0),
 balance_after integer NOT NULL CHECK (balance_after >= 0),
 reason text NOT NULL CHECK (reason <> ''),
 reference text,
 -- NULL: done by the system for the member.
 performed_by text,
 idempotency_key text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (balance_after = balance_before + amount)
);
CREATE INDEX IF NOT EXISTS balance_entries_user ON hotcollect.balance_entries(user_id,created_at DESC,id);

-- NULL: the general limit applies.
ALTER TABLE hotcollect.users ADD COLUMN IF NOT EXISTS scan_limit integer CHECK (scan_limit BETWEEN 0 AND 100000);
-- Lets a scan interrupted by a restart give its right back. No foreign key: old analyses are deleted, the usage stays.
ALTER TABLE hotcollect.ai_usage ADD COLUMN IF NOT EXISTS analysis_id uuid;
CREATE INDEX IF NOT EXISTS ai_usage_analysis ON hotcollect.ai_usage(analysis_id) WHERE analysis_id IS NOT NULL;

ALTER TABLE hotcollect.app_settings DROP CONSTRAINT IF EXISTS app_settings_key_check;
ALTER TABLE hotcollect.app_settings ADD CONSTRAINT app_settings_key_check CHECK (key IN ('pricing','ads','payments','analytics','firebase','site','scans'));
ALTER TABLE hotcollect.ad_stats DROP CONSTRAINT IF EXISTS ad_stats_placement_check;
ALTER TABLE hotcollect.ad_stats ADD CONSTRAINT ad_stats_placement_check CHECK (placement IN ('home','catalog','feed','detail','collection','scan'));

-- Same function as in 023 plus the lines for the new table and column.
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
 DELETE FROM hotcollect.balance_entries WHERE user_id=account_id;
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
   status_reason='Hesap kısıtlıyken kendi isteğinle silindi.',community_restricted=true,community_until=NULL,community_reason='',scan_limit=NULL,access_version=access_version+1 WHERE id=account_id;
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
  UPDATE hotcollect.balance_entries SET performed_by=heir WHERE performed_by=account_id;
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
INSERT INTO hotcollect.schema_versions(version) VALUES(25) ON CONFLICT DO NOTHING;
