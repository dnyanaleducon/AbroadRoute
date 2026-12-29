-- ============================================================
-- 0046: Reading passages for the online test.
--
-- Reading comprehension questions only make sense next to their passage and
-- under their group's instructions ("Questions 14-19. Choose the correct
-- heading..."). A passage is stored once, with its question groups; each of
-- its questions in study_questions points back to it.
--
-- A paper-format slot of kind "passage" draws one whole passage with all of its
-- approved questions, in order (test_module_settings.paper_blueprint).
--
-- Imported questions (e.g. the IELTS Reading kit) have no source PDF, so
-- study_questions.material_id becomes optional; source_key is the stable id of
-- an imported passage/question, so a re-import updates instead of duplicating.
--
-- Server-only (service role), like test_papers (0044): students only ever see
-- a passage through a paper drawn on the server.
-- ============================================================

create table if not exists public.study_passages (
  id               uuid primary key default gen_random_uuid(),
  exam_id          uuid not null references public.test_prep_exams (id) on delete cascade,
  section_id       uuid references public.test_prep_sections (id) on delete set null,
  -- Stable id from the source, e.g. "AR-IELTS-R-001-P1"
  source_key       text unique,
  title            text not null,
  subtitle         text,
  -- [{ "label": "A", "text": "..." }, ...] in order; label may be null
  paragraphs       jsonb not null,
  -- [{ "key", "type", "instructions", "wordLimit", "context", "table", "flow", "visual" }, ...]
  -- in order; questions reference a group by study_questions.passage_group = key
  question_groups  jsonb not null default '[]'::jsonb,
  difficulty       varchar(10) check (difficulty in ('easy', 'medium', 'hard')),
  -- Where the passage came from (shown to admins only)
  source_note      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists idx_study_passages_exam_section
  on public.study_passages (exam_id, section_id);

alter table public.study_passages enable row level security;
revoke all on public.study_passages from anon, authenticated;

alter table public.study_questions
  alter column material_id drop not null;

alter table public.study_questions
  add column if not exists passage_id    uuid references public.study_passages (id) on delete cascade,
  -- question_groups[].key of the passage
  add column if not exists passage_group text,
  -- Order within the passage (the source's question number)
  add column if not exists passage_order integer,
  add column if not exists source_key    text;

create unique index if not exists study_questions_source_key_key
  on public.study_questions (source_key);

create index if not exists idx_study_questions_passage
  on public.study_questions (passage_id, passage_order);

notify pgrst, 'reload schema';
