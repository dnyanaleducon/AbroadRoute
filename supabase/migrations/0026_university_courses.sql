-- ============================================================
-- Courses a university proposes from its portal (e.g. "MSc Robotics"),
-- beyond the site-wide program streams. A course is shown on the
-- university's public profile only once an admin approves it; any edit
-- by the university sends it back for review.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.university_courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
    -- Stream the course belongs to; NULL = not in any listed stream
    program_id VARCHAR(32) REFERENCES public.programs(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    level VARCHAR(32),
    duration VARCHAR(32),
    yearly_tuition_inr INTEGER CHECK (yearly_tuition_inr IS NULL OR yearly_tuition_inr >= 0),
    disciplines TEXT[] NOT NULL DEFAULT '{}',
    description TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT,
    submitted_by UUID,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_university_courses_university
    ON public.university_courses(university_id);
CREATE INDEX IF NOT EXISTS idx_university_courses_status
    ON public.university_courses(status);

ALTER TABLE public.university_courses ENABLE ROW LEVEL SECURITY;

-- Only approved courses are public; everything else goes through the
-- server (service role)
DROP POLICY IF EXISTS "Public Read Approved Courses" ON public.university_courses;
CREATE POLICY "Public Read Approved Courses"
    ON public.university_courses FOR SELECT
    TO public
    USING (status = 'approved');

DROP POLICY IF EXISTS "Service Role Full Access" ON public.university_courses;
CREATE POLICY "Service Role Full Access"
    ON public.university_courses FOR ALL
    TO service_role
    USING (true) WITH CHECK (true);
