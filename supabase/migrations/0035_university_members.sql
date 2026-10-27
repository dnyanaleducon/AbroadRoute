-- ============================================================
-- Team members of a university portal, besides its owner
-- (universities.claimed_by_user_id). The owner invites by email; the
-- invite is accepted when someone signs in with that (confirmed)
-- email. Members can manage everything except the team itself.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.university_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,              -- lowercase
    user_id UUID,                             -- set when the invite is accepted
    status VARCHAR(16) NOT NULL DEFAULT 'invited'
        CHECK (status IN ('invited', 'active')),
    invited_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    UNIQUE (university_id, email)
);

CREATE INDEX IF NOT EXISTS idx_university_members_user ON public.university_members(user_id);
CREATE INDEX IF NOT EXISTS idx_university_members_email ON public.university_members(email);

-- Server only (service role)
ALTER TABLE public.university_members ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
