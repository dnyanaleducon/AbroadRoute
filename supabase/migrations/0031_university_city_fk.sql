-- universities.city holds a cities.id (e.g. 'melbourne') but was never a
-- real foreign key, and the old city_id UUID column was never used.
-- Make city a foreign key to cities and drop city_id.
ALTER TABLE public.universities DROP COLUMN IF EXISTS city_id;

DO $$
DECLARE
    orphans TEXT;
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'universities_city_fkey'
          AND conrelid = 'public.universities'::regclass
    ) THEN
        RETURN;
    END IF;

    SELECT string_agg(DISTINCT u.name || ' -> ' || u.city, '; ')
      INTO orphans
      FROM public.universities u
      LEFT JOIN public.cities c ON c.id = u.city
     WHERE c.id IS NULL;

    IF orphans IS NULL THEN
        ALTER TABLE public.universities
            ADD CONSTRAINT universities_city_fkey
            FOREIGN KEY (city) REFERENCES public.cities(id)
            ON UPDATE CASCADE ON DELETE RESTRICT;
    ELSE
        -- Enforced for new and changed rows only. Fix the rows listed
        -- below, then run:
        --   ALTER TABLE public.universities VALIDATE CONSTRAINT universities_city_fkey;
        ALTER TABLE public.universities
            ADD CONSTRAINT universities_city_fkey
            FOREIGN KEY (city) REFERENCES public.cities(id)
            ON UPDATE CASCADE ON DELETE RESTRICT
            NOT VALID;
        RAISE NOTICE 'Universities whose city is not in cities: %', orphans;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_universities_city ON public.universities(city);

NOTIFY pgrst, 'reload schema';
