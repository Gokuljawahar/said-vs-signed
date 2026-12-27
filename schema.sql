CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT, language TEXT NOT NULL, owner TEXT NOT NULL, sample INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL, waiting TEXT NOT NULL DEFAULT '[]', checked INTEGER NOT NULL DEFAULT 0);
-- One row for each web page of a story. start: the number of its first line. parts: where each stretch to translate begins.
CREATE TABLE IF NOT EXISTS pages (story TEXT NOT NULL, start INTEGER NOT NULL, count INTEGER NOT NULL, lines TEXT NOT NULL, parts TEXT NOT NULL, PRIMARY KEY (story, start));
CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, story TEXT NOT NULL, line INTEGER NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, sound BLOB NOT NULL, owner TEXT NOT NULL, made INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS notes_story ON notes (story);
CREATE TABLE IF NOT EXISTS note_translations (note TEXT NOT NULL, language TEXT NOT NULL, heard TEXT NOT NULL, text TEXT NOT NULL, sound BLOB, PRIMARY KEY (note, language));
CREATE TABLE IF NOT EXISTS story_translations (story TEXT NOT NULL, language TEXT NOT NULL, part INTEGER NOT NULL, lines TEXT NOT NULL, PRIMARY KEY (story, language, part));
CREATE TABLE IF NOT EXISTS spending (day TEXT PRIMARY KEY, paise INTEGER NOT NULL);
