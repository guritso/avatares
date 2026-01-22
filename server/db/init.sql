-- init.sql

-- add pgcrypto extension
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- create users table
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  last_login TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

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