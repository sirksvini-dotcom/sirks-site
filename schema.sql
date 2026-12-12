CREATE TABLE IF NOT EXISTS sirks_videos (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_leads (email text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_access (token text PRIMARY KEY, email text NOT NULL REFERENCES sirks_leads(email), expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_meta (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_login_attempts (ip text PRIMARY KEY, attempts integer NOT NULL, until_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_video_slugs (slug text PRIMARY KEY, video_id text NOT NULL REFERENCES sirks_videos(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS sirks_lead_verifications (email text PRIMARY KEY, code_hash text NOT NULL, salt text NOT NULL, pending jsonb NOT NULL, attempts integer NOT NULL DEFAULT 0, resends integer NOT NULL DEFAULT 1, resend_until timestamptz NOT NULL, expires timestamptz NOT NULL);
