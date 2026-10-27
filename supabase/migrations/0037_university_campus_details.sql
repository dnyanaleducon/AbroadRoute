-- Campus details a university fills in from its portal, shown on its
-- public page and in Compare. NULL = not provided.
ALTER TABLE public.universities
    ADD COLUMN IF NOT EXISTS accommodation_available BOOLEAN,
    ADD COLUMN IF NOT EXISTS campus_area_acres NUMERIC(8, 1)
        CHECK (campus_area_acres IS NULL OR (campus_area_acres > 0 AND campus_area_acres <= 100000)),
    ADD COLUMN IF NOT EXISTS on_campus_work_permitted BOOLEAN;

NOTIFY pgrst, 'reload schema';
