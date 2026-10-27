-- Universities can suggest updated living costs for their city through a
-- change request. requested_data holds the figures (and the city they're
-- for); approving the request writes them to that city.
ALTER TABLE public.university_change_requests
    ADD COLUMN IF NOT EXISTS requested_data JSONB;

ALTER TABLE public.university_change_requests
    DROP CONSTRAINT IF EXISTS university_change_requests_field_check;
ALTER TABLE public.university_change_requests
    ADD CONSTRAINT university_change_requests_field_check
    CHECK (field IN ('name', 'city', 'country', 'living_costs', 'other'));

NOTIFY pgrst, 'reload schema';
