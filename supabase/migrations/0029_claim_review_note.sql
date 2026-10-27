-- Reason an admin gives when reviewing a university claim (e.g. why it
-- was rejected). Shown to the claimant in the portal and in the email.
ALTER TABLE public.university_claims
    ADD COLUMN IF NOT EXISTS review_note TEXT;

NOTIFY pgrst, 'reload schema';
