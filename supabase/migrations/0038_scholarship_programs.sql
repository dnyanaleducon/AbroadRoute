-- The programs (programs.id) a scholarship is for, so students can find
-- scholarships by what they want to study. Empty = any program at the
-- scholarship's study levels.
ALTER TABLE public.scholarships
    ADD COLUMN IF NOT EXISTS program_ids VARCHAR(32)[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_scholarships_program_ids
    ON public.scholarships USING GIN (program_ids);

NOTIFY pgrst, 'reload schema';
