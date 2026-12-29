-- ============================================================
-- 0045: Per-section online tests.
--
-- Students can take one section of an exam (e.g. IELTS Reading) on its own, or
-- the full test. A section test uses the paper-format groups of that section
-- and the time limit the admin sets for it here:
--   { "<test_prep_sections.id>": <minutes>, ... }
-- A section without an entry uses the exam's overall duration_minutes.
-- The paper itself (test_papers) already stores its own duration and items.
-- ============================================================

alter table public.test_module_settings
  add column if not exists section_durations jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
