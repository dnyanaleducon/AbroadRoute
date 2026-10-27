-- Countdown milestones a university sets for its own deadlines from the
-- university portal. NULL = a general/country milestone set by admins.
-- The tracker prefers a university's own set for that university's
-- deadlines over the country/type sets.
ALTER TABLE public.deadline_milestones
    ADD COLUMN IF NOT EXISTS university_id UUID
        REFERENCES public.universities(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_deadline_milestones_university_id
    ON public.deadline_milestones(university_id);

NOTIFY pgrst, 'reload schema';
