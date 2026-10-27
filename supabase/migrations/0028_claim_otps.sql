-- Verification codes for university profile claims, one per
-- official email + university pair. Kept in the database (not server
-- memory) so they survive restarts and work across server instances.
-- Only a SHA-256 hash of the code is stored.
CREATE TABLE IF NOT EXISTS public.claim_otps (
    key TEXT PRIMARY KEY,                       -- 'email::university_id'
    code_hash TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    attempts SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claim_otps_expires_at
    ON public.claim_otps(expires_at);

-- Server only (service role); no policies for anon or signed-in users
ALTER TABLE public.claim_otps ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
