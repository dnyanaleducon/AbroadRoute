-- City entered when claiming an institution that isn't in the catalog yet.
-- universities.city is a required foreign key to cities.id, so approving
-- such a claim needs a real city to create the university with.
ALTER TABLE university_claims
    ADD COLUMN IF NOT EXISTS city_name VARCHAR(128);
