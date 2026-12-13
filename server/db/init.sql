-- init.sql

-- add pgcrypto extension
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- create table for users
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  email_hash TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  api_key_seed BYTEA NOT NULL DEFAULT gen_random_bytes(32),
  last_login TIMESTAMPTZ,
  suspended_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS users_registration_order ON public.users (created_at, id);

-- create table for avatars
CREATE TABLE IF NOT EXISTS public.avatars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  image_url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_user
    FOREIGN KEY(user_id) 
    REFERENCES public.users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS avatars_user_id ON public.avatars (user_id);

CREATE UNIQUE INDEX IF NOT EXISTS avatars_one_current_per_user
  ON public.avatars (user_id) WHERE is_current;

-- create table for refresh tokens
CREATE TABLE IF NOT EXISTS public.refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT fk_refresh_user
    FOREIGN KEY(user_id)
    REFERENCES public.users(id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id
  ON public.refresh_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at
  ON public.refresh_tokens(expires_at);

-- create app_write role and add permissions
CREATE ROLE app_write;
GRANT USAGE ON SCHEMA public TO app_write;
GRANT INSERT, SELECT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_write;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_write;

-- create a user defined on enviroment variable
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = current_setting('app.db_user', true)) THEN
    EXECUTE format('CREATE USER %I WITH PASSWORD %L', 
      current_setting('app.db_user', true),
      current_setting('app.db_pass', true)
    );
  END IF;
END
$$;

-- add app_write role to the user
DO $$
BEGIN
  EXECUTE format('GRANT app_write TO %I', current_setting('app.db_user', true));
END
$$;
