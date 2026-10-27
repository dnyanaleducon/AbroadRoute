-- Shared fixed-window rate limits (e.g. claim verification codes), so
-- limits hold across restarts and server instances.
CREATE TABLE IF NOT EXISTS public.rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON public.rate_limits(reset_at);

-- Server only (service role)
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Counts one hit for p_key; returns false once p_limit hits happen
-- within the window. Atomic, so concurrent requests can't slip past.
CREATE OR REPLACE FUNCTION public.rate_limit_hit(
    p_key TEXT,
    p_limit INTEGER,
    p_window_ms INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    hits INTEGER;
BEGIN
    INSERT INTO public.rate_limits AS r (key, count, reset_at)
    VALUES (p_key, 1, NOW() + make_interval(secs => p_window_ms / 1000.0))
    ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN r.reset_at <= NOW() THEN 1 ELSE r.count + 1 END,
        reset_at = CASE
            WHEN r.reset_at <= NOW()
                THEN NOW() + make_interval(secs => p_window_ms / 1000.0)
            ELSE r.reset_at
        END
    RETURNING count INTO hits;

    -- Now and then, clear out windows that ended a day ago
    IF random() < 0.01 THEN
        DELETE FROM public.rate_limits WHERE reset_at < NOW() - INTERVAL '1 day';
    END IF;

    RETURN hits <= p_limit;
END;
$$;

-- Functions are executable by everyone by default; keep this server only
REVOKE ALL ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(TEXT, INTEGER, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
