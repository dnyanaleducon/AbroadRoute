-- Profile details a university fills in from its portal, shown on its
-- public page. NULL = not provided.
ALTER TABLE public.universities
    ADD COLUMN IF NOT EXISTS about TEXT,
    ADD COLUMN IF NOT EXISTS website_url TEXT,
    ADD COLUMN IF NOT EXISTS admissions_email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS admissions_phone VARCHAR(32),
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS established_year SMALLINT
        CHECK (established_year IS NULL OR (established_year >= 1000 AND established_year <= 2100)),
    ADD COLUMN IF NOT EXISTS total_students INTEGER
        CHECK (total_students IS NULL OR total_students >= 0),
    ADD COLUMN IF NOT EXISTS international_students_pct NUMERIC(4, 1)
        CHECK (international_students_pct IS NULL OR (international_students_pct >= 0 AND international_students_pct <= 100));

NOTIFY pgrst, 'reload schema';
