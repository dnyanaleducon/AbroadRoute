-- ============================================================
-- Daily view counts of each university's public profile page, for the
-- portal's analytics. One row per university per day: no visitor data
-- is stored.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.university_page_views (
    university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
    viewed_on DATE NOT NULL,
    views INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (university_id, viewed_on)
);

-- Server only (service role)
ALTER TABLE public.university_page_views ENABLE ROW LEVEL SECURITY;

-- Adds one view to today's count (atomic)
CREATE OR REPLACE FUNCTION public.record_university_view(p_university_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    INSERT INTO public.university_page_views (university_id, viewed_on, views)
    VALUES (p_university_id, (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE, 1)
    ON CONFLICT (university_id, viewed_on)
    DO UPDATE SET views = public.university_page_views.views + 1;
$$;

-- Functions are executable by everyone by default; keep this server only
REVOKE ALL ON FUNCTION public.record_university_view(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_university_view(UUID) TO service_role;

NOTIFY pgrst, 'reload schema';
