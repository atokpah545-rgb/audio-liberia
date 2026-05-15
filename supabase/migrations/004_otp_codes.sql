-- Custom OTP codes table — fully managed by our edge functions.
-- Supabase Auth is not involved in generation or sending.
CREATE TABLE IF NOT EXISTS otp_codes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text        NOT NULL,
  code        text        NOT NULL,
  expires_at  timestamptz NOT NULL,
  used        boolean     NOT NULL DEFAULT false,
  created_at  timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_email ON otp_codes(email);

-- Only service role (edge functions) can read/write — no public access
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
