-- ============================================================
-- Requests from a university to change details it can't edit itself
-- (its name, city or country, or anything else). Admins review them;
-- an approved name change is applied automatically, other changes are
-- made by the admin in the Universities tab.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.university_change_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
    field VARCHAR(16) NOT NULL CHECK (field IN ('name', 'city', 'country', 'other')),
    current_value TEXT,
    requested_value TEXT NOT NULL,
    reason TEXT,
    status VARCHAR(16) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT,
    submitted_by UUID,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_university_change_requests_university
    ON public.university_change_requests(university_id);
CREATE INDEX IF NOT EXISTS idx_university_change_requests_status
    ON public.university_change_requests(status);

-- Server only (service role)
ALTER TABLE public.university_change_requests ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
