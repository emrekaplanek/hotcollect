-- Standard and Pro memberships, lifetime AI rights, usage days, advertising counters and settings. Additive: no existing row is lost.

-- A failed image analysis gives its right back. The ledger itself stays append-only.
CREATE TABLE IF NOT EXISTS hotcollect.ai_refunds(
 usage_id uuid PRIMARY KEY REFERENCES hotcollect.ai_usage(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);

-- One row per Pro period source: an administrator's grant or a subscription confirmed by the payment provider itself.
CREATE TABLE IF NOT EXISTS hotcollect.subscriptions(
 id uuid PRIMARY KEY,
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 source text NOT NULL CHECK (source IN ('admin','iyzico','apple','google')),
 external_id text NOT NULL,
 checkout_token text,
 status text NOT NULL CHECK (status IN ('Pending','Active','Ended')),
 paid_until timestamptz,
 auto_renew boolean NOT NULL DEFAULT false,
 -- The payment provider has been told not to charge again.
 stopped boolean NOT NULL DEFAULT false,
 amount numeric(12,2) CHECK (amount >= 0),
 currency text CHECK (currency ~ '^[A-Z]{3}$'),
 test boolean NOT NULL DEFAULT false,
 granted_by text,
 reminded_until timestamptz,
 checked_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(source, external_id)
);
CREATE INDEX IF NOT EXISTS subscriptions_user ON hotcollect.subscriptions(user_id, status);
CREATE INDEX IF NOT EXISTS subscriptions_active ON hotcollect.subscriptions(status, paid_until);
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_checkout ON hotcollect.subscriptions(checkout_token) WHERE checkout_token IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_one_grant ON hotcollect.subscriptions(user_id) WHERE source='admin' AND status='Active';

-- Which days an account used the app, and how many on-device scans it reported. No scan content.
CREATE TABLE IF NOT EXISTS hotcollect.usage_days(
 user_id text NOT NULL REFERENCES hotcollect.users(id),
 day date NOT NULL,
 scans integer NOT NULL DEFAULT 0 CHECK (scans >= 0),
 PRIMARY KEY(user_id, day)
);

-- Daily totals only: nobody's advertising history is stored.
CREATE TABLE IF NOT EXISTS hotcollect.ad_stats(
 day date NOT NULL,
 platform text NOT NULL CHECK (platform IN ('web','ios','android')),
 placement text NOT NULL CHECK (placement IN ('catalog','detail','collection','scan')),
 impressions bigint NOT NULL DEFAULT 0,
 clicks bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(day, platform, placement)
);

-- Settings changed from the admin panel. Secrets inside are encrypted by the application before they are stored.
CREATE TABLE IF NOT EXISTS hotcollect.app_settings(
 key text PRIMARY KEY CHECK (key IN ('pricing','ads','payments')),
 value jsonb NOT NULL,
 version integer NOT NULL DEFAULT 1,
 updated_by text,
 updated_at timestamptz NOT NULL DEFAULT now()
);

-- Administrators who could already see members may now also move them between the plans.
UPDATE hotcollect.admin_grants SET permissions=array_append(permissions,'PlansManage'),version=version+1
 WHERE role='Admin' AND 'UsersRead'=ANY(permissions) AND NOT 'PlansManage'=ANY(permissions);

-- Same function as in 020 plus the lines for the new tables.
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
INSERT INTO hotcollect.schema_versions(version) VALUES(22) ON CONFLICT DO NOTHING;
