-- =============================================================
-- Vault for API Key Storage
-- Secure storage for third-party API keys in Supabase
-- =============================================================

-- Supabase Vault extension (enable in Dashboard → Extensions)
-- CREATE EXTENSION IF NOT EXISTS supabase_vault;

-- ---------------------------------------------------------
-- Option A: Using Supabase Vault (recommended)
-- Store secrets encrypted, access only from server-side
-- ---------------------------------------------------------

-- Store a secret
-- SELECT vault.create_secret('sk-abc123...', 'openai_api_key', 'OpenAI API key for AI features');

-- Read a secret (only works in SECURITY DEFINER functions or with service role)
-- SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'openai_api_key';

-- Example: function that uses vault secret
-- CREATE OR REPLACE FUNCTION public.get_api_key(key_name TEXT)
-- RETURNS TEXT
-- LANGUAGE sql
-- SECURITY DEFINER
-- SET search_path = public, vault
-- AS $$
--   SELECT decrypted_secret
--   FROM vault.decrypted_secrets
--   WHERE name = key_name
--   LIMIT 1;
-- $$;

-- ---------------------------------------------------------
-- Option B: Custom secrets table (if Vault not available)
-- Less secure but works everywhere
-- ---------------------------------------------------------

CREATE TABLE public.app_secrets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  value TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS: NO policies = inaccessible via API
-- Access ONLY through SECURITY DEFINER functions
ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;

-- Function to read a secret (server-side only)
CREATE OR REPLACE FUNCTION public.get_secret(secret_key TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT value
  FROM public.app_secrets
  WHERE key = secret_key
  LIMIT 1;
$$;

-- Function to set/update a secret (admin only)
CREATE OR REPLACE FUNCTION public.set_secret(
  secret_key TEXT,
  secret_value TEXT,
  secret_description TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can manage secrets';
  END IF;

  INSERT INTO public.app_secrets (key, value, description)
  VALUES (secret_key, secret_value, secret_description)
  ON CONFLICT (key)
  DO UPDATE SET
    value = EXCLUDED.value,
    description = COALESCE(EXCLUDED.description, public.app_secrets.description),
    updated_at = now();
END;
$$;

-- Function to delete a secret (admin only)
CREATE OR REPLACE FUNCTION public.delete_secret(secret_key TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only admins can manage secrets';
  END IF;

  DELETE FROM public.app_secrets WHERE key = secret_key;
END;
$$;

-- ---------------------------------------------------------
-- Usage examples
-- ---------------------------------------------------------

-- Store:
-- SELECT public.set_secret('stripe_secret_key', 'sk_live_...', 'Stripe production key');
-- SELECT public.set_secret('openai_api_key', 'sk-...', 'OpenAI for content generation');

-- Read (in Edge Function or server code):
-- SELECT public.get_secret('stripe_secret_key');

-- Delete:
-- SELECT public.delete_secret('old_unused_key');

-- ---------------------------------------------------------
-- IMPORTANT: Security notes
-- ---------------------------------------------------------
-- 1. NEVER expose get_secret() to the client (no RLS policy = safe)
-- 2. Values are stored as plaintext in Option B — Vault encrypts them
-- 3. Use environment variables for Supabase's own keys (URL, anon, service)
-- 4. Rotate keys regularly — update with set_secret()
-- 5. Audit access — consider adding a log table for secret reads
