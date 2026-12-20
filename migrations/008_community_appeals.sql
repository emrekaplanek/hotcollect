CREATE TABLE IF NOT EXISTS hotcollect.content_appeals(
 id uuid PRIMARY KEY,content_id uuid NOT NULL REFERENCES hotcollect.community_content(id),user_id text NOT NULL REFERENCES hotcollect.users(id),
 message text NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),status text NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Resolved')),
 resolution text,reviewed_by text,created_at timestamptz NOT NULL DEFAULT now(),reviewed_at timestamptz);
CREATE UNIQUE INDEX IF NOT EXISTS content_one_pending_appeal ON hotcollect.content_appeals(content_id) WHERE status='Pending';
INSERT INTO hotcollect.schema_versions(version) VALUES(8) ON CONFLICT DO NOTHING;
