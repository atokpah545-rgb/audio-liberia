-- SMTP configuration table
-- No RLS policies = only service role (edge functions) can access
CREATE TABLE IF NOT EXISTS smtp_config (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  host        text        NOT NULL,
  port        integer     NOT NULL DEFAULT 587,
  secure      boolean     NOT NULL DEFAULT false,
  username    text        NOT NULL,
  password    text        NOT NULL,
  from_email  text        NOT NULL,
  from_name   text        NOT NULL DEFAULT 'Audio Liberia',
  active      boolean     NOT NULL DEFAULT true,
  created_at  timestamptz DEFAULT now(),
  updated_at  timestamptz DEFAULT now()
);

ALTER TABLE smtp_config ENABLE ROW LEVEL SECURITY;
