-- A variant with an approved catalog photo can receive a new contribution.
-- One approved photo and at most one waiting contribution per variant; approving
-- the new one marks the previous approved photo 'Replaced'. Idempotent: runs on every start.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'hotcollect.photos'::regclass AND conname = 'photos_status_check'
      AND pg_get_constraintdef(oid) LIKE '%Replaced%') THEN
    ALTER TABLE hotcollect.photos DROP CONSTRAINT IF EXISTS photos_status_check;
    ALTER TABLE hotcollect.photos ADD CONSTRAINT photos_status_check
      CHECK(status IN ('Private','Pending','Processing','Approved','Rejected','Inconclusive','Failed','Removed','Replaced'));
  END IF;
END $$;
DROP INDEX IF EXISTS hotcollect.one_active_photo;
CREATE UNIQUE INDEX IF NOT EXISTS one_approved_photo ON hotcollect.photos(variant_id) WHERE status = 'Approved';
CREATE UNIQUE INDEX IF NOT EXISTS one_waiting_photo ON hotcollect.photos(variant_id) WHERE status IN ('Pending','Processing');
INSERT INTO hotcollect.schema_versions(version) VALUES(3) ON CONFLICT DO NOTHING;
