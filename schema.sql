CREATE TABLE IF NOT EXISTS books (id TEXT PRIMARY KEY, title TEXT NOT NULL, starter TEXT NOT NULL, language TEXT NOT NULL, owner TEXT NOT NULL, sample INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
-- A page is kept as its neighbouring word pairs. The photo is never stored.
CREATE TABLE IF NOT EXISTS pages (id TEXT PRIMARY KEY, book TEXT NOT NULL, pairs TEXT NOT NULL, made INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pages_book ON pages (book);
-- open: the secret that plays a voice. It is given out only when a photo matches the page.
CREATE TABLE IF NOT EXISTS voices (id TEXT PRIMARY KEY, open TEXT NOT NULL UNIQUE, book TEXT NOT NULL, page TEXT NOT NULL, number INTEGER NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, sound BLOB NOT NULL, owner TEXT NOT NULL, made INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS voices_book ON voices (book);
CREATE TABLE IF NOT EXISTS translations (voice TEXT NOT NULL, language TEXT NOT NULL, heard TEXT NOT NULL, text TEXT NOT NULL, sound BLOB, PRIMARY KEY (voice, language));
CREATE TABLE IF NOT EXISTS spending (day TEXT PRIMARY KEY, paise INTEGER NOT NULL);
