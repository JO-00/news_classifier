-- 1. Create source_type ENUM
CREATE TYPE source_type AS ENUM (
  'linkedin', 
  'rss', 
  'file', 
  'web_search', 
  'facebook'
);


-- 2. Create sources table
CREATE TABLE IF NOT EXISTS sources (
  id SERIAL PRIMARY KEY,
  type source_type NOT NULL,
  profile_name VARCHAR(255) NULL,
  CONSTRAINT unique_type_profile UNIQUE (type, profile_name),
  CONSTRAINT not_empty_profile_name CHECK (profile_name IS NOT NULL AND profile_name <> '')
);

-- 3. Create documents table
CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  document_key VARCHAR(255) UNIQUE NOT NULL,
  source_id INT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  author VARCHAR(255) NOT NULL,
  published_at TIMESTAMPTZ NOT NULL,
  content TEXT NOT NULL,
  content_hash VARCHAR(64) UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- 4. Articles below, not posts !
CREATE TABLE IF NOT EXISTS ARTICLES (
article_id SERIAL PRIMARY KEY,
article_name varchar(100),
article_hash varchar(64) UNIQUE
);

CREATE TABLE IF NOT EXISTS entities (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    source_ids INTEGER[] DEFAULT '{}'
);

-- Index for speedy queries by author and source
CREATE INDEX IF NOT EXISTS idx_docs_author_source ON documents (author, source_id, published_at DESC);