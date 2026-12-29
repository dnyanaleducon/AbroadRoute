-- ============================================================
-- 0044: Generated online mock-test papers.
--
-- When a student starts an online test, the server draws random approved
-- questions from study_questions to fill the exam's paper format
-- (test_module_settings.paper_blueprint) and stores the paper here: which
-- question sits in each slot and the marks the format gives it.
-- Grading reads the paper back from this table, so the marks and the set of
-- questions cannot be changed by the browser, and each paper is graded once.
--
-- Server-only (service role), like the other private tables (0023).
-- ============================================================

create table if not exists public.test_papers (
  id                uuid primary key default gen_random_uuid(),
  exam_id           uuid not null references public.test_prep_exams (id) on delete cascade,
  duration_minutes  integer not null check (duration_minutes > 0),
  -- [{ "questionId": "<study_questions.id>", "marks": 2, "groupIndex": 0 }, ...] in paper order
  items             jsonb not null,
  created_at        timestamptz not null default now(),
  -- Set once, when the student submits
  submitted_at      timestamptz,
  answers           jsonb,
  result            jsonb
);

create index if not exists idx_test_papers_exam_created
  on public.test_papers (exam_id, created_at desc);

alter table public.test_papers enable row level security;
revoke all on public.test_papers from anon, authenticated;

notify pgrst, 'reload schema';
