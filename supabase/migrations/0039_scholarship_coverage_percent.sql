-- Share of tuition a scholarship covers (1-100), so students can see
-- results grouped by percentage. NULL = not stated (a fully funded
-- scholarship counts as 100%).
ALTER TABLE public.scholarships
    ADD COLUMN IF NOT EXISTS coverage_percent SMALLINT
        CHECK (coverage_percent IS NULL OR (coverage_percent >= 1 AND coverage_percent <= 100));

NOTIFY pgrst, 'reload schema';
