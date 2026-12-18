-- Med Nexus guest trial (Cloudflare D1). Guest files are never stored: only the text extracted in the browser.
CREATE TABLE IF NOT EXISTS guests (id TEXT PRIMARY KEY, created INTEGER NOT NULL, lecture_id TEXT);
CREATE TABLE IF NOT EXISTS counters (k TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lectures (id TEXT PRIMARY KEY, guest_id TEXT NOT NULL, title TEXT NOT NULL, page_count INTEGER NOT NULL, pages TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, lock_until INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sections (lecture_id TEXT NOT NULL, ord INTEGER NOT NULL, key TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', data TEXT, attempts INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0, error TEXT, model TEXT, started INTEGER, finished INTEGER, ms INTEGER, PRIMARY KEY (lecture_id, key));
CREATE INDEX IF NOT EXISTS lectures_expires ON lectures(expires);
CREATE TABLE IF NOT EXISTS guest_cases (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS guest_sims (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS guest_osce (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS guest_saudi (lecture_id TEXT PRIMARY KEY, data TEXT NOT NULL, model TEXT, updated INTEGER NOT NULL);
