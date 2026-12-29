-- ============================================================
-- 0043: Leads from the test-prep online mock test.
--
-- The mock-test form asks for name, phone and email only: the student
-- never picks a study program there. program_target becomes optional
-- (null = not given) instead of being filled with an invented value,
-- and test_prep_exam_id records which exam's mock test the lead took.
-- Buyer filters on program_target skip these leads until it is known.
-- ============================================================

alter table public.leads
  alter column program_target drop not null;

alter table public.leads
  add column if not exists test_prep_exam_id uuid
    references public.test_prep_exams (id) on delete set null;

-- Every lead still says what it is about: a program, an exam, or both
alter table public.leads
  drop constraint if exists leads_program_or_exam;
alter table public.leads
  add constraint leads_program_or_exam
    check (program_target is not null or test_prep_exam_id is not null);

create index if not exists idx_leads_test_prep_exam
  on public.leads (test_prep_exam_id)
  where test_prep_exam_id is not null;
