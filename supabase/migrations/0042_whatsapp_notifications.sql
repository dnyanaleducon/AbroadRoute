-- ============================================================
-- 0042: WhatsApp notifications beyond the sign-up OTP.
--
-- university_whatsapp_alerts: the number a university chose, in its
--   portal, to get inquiry and review alerts on. Kept out of the public
--   universities table: it is a private contact, not admissions_phone.
-- whatsapp_reminder_log: one row per deadline reminder sent to a
--   student, so the daily job never sends the same reminder twice.
-- Both are server-only (service role).
-- ============================================================

create table if not exists public.university_whatsapp_alerts (
  university_id  uuid primary key references public.universities (id) on delete cascade,
  phone          text not null check (phone ~ '^[1-9][0-9]{7,14}$'),  -- country code + number, digits only
  opted_in_by    uuid not null,                                       -- auth user who turned alerts on
  opted_in_at    timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.whatsapp_reminder_log (
  id             uuid primary key default gen_random_uuid(),
  dedupe_key     text not null unique,                                -- deadline id : phone : days before
  phone          text not null,
  deadline_id    uuid,
  status         text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  wa_message_id  text,
  error          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists whatsapp_reminder_log_created_idx on public.whatsapp_reminder_log (created_at);

alter table public.university_whatsapp_alerts enable row level security;
alter table public.whatsapp_reminder_log      enable row level security;
revoke all on public.university_whatsapp_alerts, public.whatsapp_reminder_log from anon, authenticated;

notify pgrst, 'reload schema';
