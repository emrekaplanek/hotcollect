-- Reversible account deactivation; existing Deleted tombstones are not restored automatically.
ALTER TABLE hotcollect.users DROP CONSTRAINT users_account_status_check;
ALTER TABLE hotcollect.users ADD CONSTRAINT users_account_status_check CHECK(account_status IN ('Active','Inactive','Suspended','Banned','Deleted'));
ALTER TABLE hotcollect.account_appeals ADD COLUMN decision text CHECK(decision IN ('Approved','Rejected'));
ALTER TABLE hotcollect.account_appeals ADD COLUMN version integer NOT NULL DEFAULT 1;
INSERT INTO hotcollect.schema_versions(version) VALUES(13);
