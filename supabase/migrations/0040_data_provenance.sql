-- ============================================================
-- Who entered what: admin-entered data, university-owner-entered data
-- and admin overrides.
--
-- 1. University profile fields: one row per field that has been set
--    since this migration (no row = source not recorded). An admin
--    override locks the field: the university's later edits are kept in
--    university_value but not shown; releasing the override restores it.
-- 2. Scholarships, deadlines and milestones: who added the entry, who
--    last edited it, and whether an admin locked it against university
--    edits. NULL = not recorded (entries made before this migration).
-- ============================================================

CREATE TABLE IF NOT EXISTS public.university_field_sources (
    university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
    field VARCHAR(64) NOT NULL, -- universities column name
    source VARCHAR(16) NOT NULL CHECK (source IN ('admin', 'university')),
    overridden BOOLEAN NOT NULL DEFAULT FALSE,
    -- The university's own latest value, kept while an admin override is on
    has_university_value BOOLEAN NOT NULL DEFAULT FALSE,
    university_value JSONB,
    updated_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (university_id, field)
);

-- Server only (service role)
ALTER TABLE public.university_field_sources ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.scholarships
    ADD COLUMN IF NOT EXISTS entered_by VARCHAR(16) CHECK (entered_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS last_edited_by VARCHAR(16) CHECK (last_edited_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS admin_locked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.application_deadlines
    ADD COLUMN IF NOT EXISTS entered_by VARCHAR(16) CHECK (entered_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS last_edited_by VARCHAR(16) CHECK (last_edited_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS admin_locked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.deadline_milestones
    ADD COLUMN IF NOT EXISTS entered_by VARCHAR(16) CHECK (entered_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS last_edited_by VARCHAR(16) CHECK (last_edited_by IN ('admin', 'university')),
    ADD COLUMN IF NOT EXISTS admin_locked BOOLEAN NOT NULL DEFAULT FALSE;

NOTIFY pgrst, 'reload schema';
