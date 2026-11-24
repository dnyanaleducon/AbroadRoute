-- AbroadRoute: DPDP consent ledger (capture layer), ported from the Distance MBA College ledger
-- (DMC website repo, supabase/migrations/0013_consent_ledger.sql).
-- Run once in Supabase Dashboard -> SQL Editor, after 0040_data_provenance.sql.
--
-- REQUIRED BEFORE DEPLOYING the code that ships with it: lead forms, sign-up, partner onboarding
-- and university claims now record consent through these functions and refuse to save without
-- it. Until this runs, those forms answer with an error instead of saving.
--
-- What it adds
--   leads.submission_id / ip / ip_source /    the browser's one-off id for a submission (a retry
--   user_agent / form_source /                with the same id is not saved twice), where the
--   consent_notice_version                    request came from, which form, which notice it accepted
--   consent_notices      every version of every consent / agreement wording shown, with SHA-256
--   consent_events       append-only, hash-chained history of grant / deny / withdraw decisions:
--                        server timestamp, IP and the header it came from, user agent, submission
--                        id, Vercel request id, verification method
--   consent_current      view: the latest decision per person and purpose
--   submit_lead_with_consent()  a lead and its consent events in one transaction (all or nothing)
--   record_consent()     consent events for an account / partner / claim, all or nothing
--   verify_consent_events()  recomputes the hash chain for one person
--
-- All of it is private: RLS on, no policies, anon / authenticated get nothing, so only the server
-- (secret key) can read or write it. Consent events cannot be updated or deleted; a future
-- lawful-erasure job may do so only after `set local abroadroute.allow_erasure = 'on'` in its own
-- transaction.
--
-- Notice wording: each seeded text below must match src/lib/consent/notices.ts EXACTLY (the
-- functions refuse a mismatch). To change wording, add a new version here (and set retired_at on
-- the old one), then change the version and text in notices.ts together.

-- ---------- replace a stray, empty Distance MBA College ledger ----------

-- DMC's own 0013_consent_ledger.sql was once run against this database, leaving its consent
-- tables, view and functions here (DMC-shaped: lead-only, no subject_type). They conflict with
-- the ledger below. They are removed only if every one of them is empty; if any holds a record,
-- this migration stops and changes nothing, so no consent evidence can ever be dropped by it.
do $$
declare
  v_rows bigint := 0;
  t text;
begin
  if to_regclass('public.consent_events') is null
     or exists (select 1 from information_schema.columns
                where table_schema = 'public' and table_name = 'consent_events' and column_name = 'subject_type') then
    return;  -- nothing stray here (fresh database, or this migration already ran)
  end if;

  foreach t in array array['consent_events', 'privacy_requests', 'data_disclosures', 'evidence_exports'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into v_rows;
      if v_rows > 0 then
        raise exception 'public.% holds % record(s) from the earlier Distance MBA College ledger: not replacing it. Move or export those records first.', t, v_rows;
      end if;
    end if;
  end loop;

  drop view if exists public.consent_current;
  drop function if exists public.submit_lead(jsonb, jsonb, jsonb, jsonb);
  drop function if exists public.withdraw_consent(text, text[], text, jsonb);
  drop function if exists public.verify_consent_events(text);
  drop table if exists public.evidence_exports, public.data_disclosures, public.privacy_requests, public.consent_events, public.consent_notices cascade;
  drop function if exists public.consent_events_chain();
  drop function if exists public.forbid_evidence_change();
  raise notice 'Removed the empty Distance MBA College consent ledger; creating the AbroadRoute one.';
end $$;

-- ---------- leads: evidence columns and idempotency key ----------

alter table public.leads
  add column if not exists submission_id          uuid,
  add column if not exists ip                     text,
  add column if not exists ip_source              text,   -- vercel_forwarded_for / x_forwarded_for / x_real_ip / unavailable
  add column if not exists user_agent             text,
  add column if not exists form_source            text,   -- which form sent it: lead-modal, country-inquiry, ...
  add column if not exists consent_notice_version text;   -- the notice the lead accepted (details in consent_events)

create unique index if not exists leads_submission_id_key on public.leads (submission_id) where submission_id is not null;

-- ---------- notice versions ----------

create table if not exists public.consent_notices (
  id              uuid primary key default gen_random_uuid(),
  version         text not null unique,     -- "LEAD-2026-11-v1"; src/lib/consent/notices.ts
  form_scope      text not null,            -- which forms show it
  exact_text      text not null,            -- the checkbox wording exactly as shown ({university} = placeholder)
  text_sha256     text not null,
  document_text   text,                     -- the agreement body shown with the box, when there is one
  document_sha256 text,
  purposes        jsonb not null,           -- { "PURPOSE_KEY": "what ticking the box authorises", ... }
  required        boolean not null default false,  -- the box must be ticked: every purpose granted
  effective_at    timestamptz not null default now(),
  retired_at      timestamptz,              -- set when a new version replaces it; submissions against it are refused
  created_at      timestamptz not null default now()
);

insert into public.consent_notices (version, form_scope, exact_text, text_sha256, document_text, document_sha256, purposes, required)
select v.version, v.scope, v.txt, encode(sha256(convert_to(v.txt, 'UTF8')), 'hex'),
       v.doc, case when v.doc is null then null else encode(sha256(convert_to(v.doc, 'UTF8')), 'hex') end,
       v.purposes, v.required
from (
  values
  (
    'LEAD-2026-11-v1', 'lead-forms',
    $t$I agree to AbroadRoute's Terms and Conditions and Privacy Policy and consent to be contacted by AbroadRoute or its partner universities about my enquiry and related offers via WhatsApp, SMS, email or phone.$t$,
    null::text,
    jsonb_build_object(
      'ENQUIRY_RESPONSE',           'Use my details to respond to this enquiry',
      'ABROADROUTE_OFFERS',         'Related offers and updates from AbroadRoute',
      'PARTNER_UNIVERSITY_CONTACT', 'Contact from AbroadRoute''s partner universities',
      'CHANNEL_WHATSAPP',           'Contact on WhatsApp',
      'CHANNEL_SMS_EMAIL',          'Contact by SMS and email',
      'CHANNEL_PHONE',              'Contact by phone call'
    ),
    true
  ),
  (
    'SIGNUP-2026-11-v1', 'signup',
    $t$I agree to the Terms & Privacy Policy, consenting to academic data processing under the DPDP Act 2023.$t$,
    null::text,
    jsonb_build_object(
      'ACCOUNT_SERVICES',         'Create and run my AbroadRoute account',
      'ACADEMIC_DATA_PROCESSING', 'Process my academic details to guide my study abroad choices'
    ),
    true
  ),
  (
    'SIGNUP-UPDATES-2026-11-v1', 'signup',
    $t$Send scholarship deadlines, intake alerts, and visa updates via WhatsApp (Optional).$t$,
    null::text,
    jsonb_build_object(
      'WHATSAPP_UPDATES', 'Scholarship deadlines, intake alerts and visa updates on WhatsApp'
    ),
    false
  ),
  (
    'B2B-MSA-2026-11-v1', 'partner-onboarding',
    $t$I have read and accept the AbroadRoute B2B Master Service Agreement and commercial terms.$t$,
    concat_ws(E'\n',
      $t$Terms of B2B Lead Delivery & Data Protection:$t$,
      $t$1. 100% OTP Verification Guarantee: AbroadRoute guarantees that all leads dispatched to the Buyer have completed mandatory SMS/WhatsApp OTP mobile verification at the point of inquiry submission.$t$,
      $t$2. 24-Hour Dispute Resolution: If a student provided an unreachable phone number or is fundamentally mismatched with the buyer's targeting criteria, the Buyer may file a 1-click dispute within 72 hours. Approved disputes are 100% credited back to the Buyer's wallet within 24 hours.$t$,
      $t$3. Data Privacy & DPDP Compliance: In accordance with India's Digital Personal Data Protection (DPDP) Act, Buyer agrees to contact the student exclusively for international admissions advisory and shall not resell or distribute student data to unauthorized third parties.$t$,
      $t$4. Exclusivity & Fair Practice: Shared leads are distributed to a maximum of 3 verified consultants; Semi-Exclusive leads to a maximum of 2; Exclusive leads are dispatched exclusively to 1 buyer.$t$
    ),
    jsonb_build_object(
      'B2B_MSA', 'Accept the AbroadRoute B2B Master Service Agreement and commercial terms'
    ),
    true
  ),
  (
    'B2B-SLA-2026-11-v1', 'partner-onboarding',
    $t$I agree to the 24-Hour Lead Response SLA and DPDP compliant student data handling guidelines.$t$,
    null::text,
    jsonb_build_object(
      'B2B_SLA', 'Respond to leads within 24 hours and handle student data under DPDP guidelines'
    ),
    true
  ),
  (
    'UNIVERSITY-CLAIM-2026-11-v1', 'university-claim',
    $t$I declare and confirm that I am an authorized representative of {university} empowered to manage course listings, student admissions inquiries, and partnership terms on AbroadRoute.$t$,
    null::text,
    jsonb_build_object(
      'AUTHORISED_REPRESENTATIVE', 'Declares authority to manage this university''s AbroadRoute profile'
    ),
    true
  )
) as v(version, scope, txt, doc, purposes, required)
on conflict (version) do nothing;

-- ---------- consent events (append-only, hash-chained) ----------

create table if not exists public.consent_events (
  id                  uuid primary key default gen_random_uuid(),
  seq                 bigserial unique,                          -- insertion order of the hash chain
  subject_type        text not null check (subject_type in ('lead', 'account', 'buyer', 'university_claim')),
  subject_id          uuid not null,                             -- leads.id / auth user id / buyers.id / university_claims.id
  phone               text check (phone ~ '^[0-9]{10}$'),       -- the data principal, when known by number
  email               text,                                      -- the data principal, when known by email
  notice_id           uuid not null references public.consent_notices (id),
  purpose_key         text not null,
  action              text not null check (action in ('grant', 'deny', 'withdraw')),
  context             jsonb not null default '{}'::jsonb,        -- e.g. sign-up role, the university a claim is for
  actor_type          text not null check (actor_type in ('student', 'partner', 'university', 'operator', 'system')),
  source              text not null,                             -- lead_form / signup / partner_onboarding / university_claim
  form_source         text,                                      -- which form: lead-modal, country-inquiry, ...
  observed_ip         inet,
  ip_source           text,
  user_agent          text,
  submission_id       uuid,
  request_id          text,                                      -- Vercel request id, for correlating with logs
  verification_method text not null default 'none'
                      check (verification_method in ('none', 'whatsapp_otp', 'email_otp', 'signed_in_confirmed_email')),
  recorded_at         timestamptz not null default now(),        -- database clock (UTC), never the browser's
  prev_sha256         text,
  event_sha256        text not null,
  check (phone is not null or email is not null)
);

create index if not exists consent_events_phone_idx   on public.consent_events (phone, purpose_key, recorded_at desc) where phone is not null;
create index if not exists consent_events_email_idx   on public.consent_events (lower(email), purpose_key, recorded_at desc) where email is not null;
create index if not exists consent_events_subject_idx on public.consent_events (subject_type, subject_id, recorded_at);

-- The digest covers every field in a fixed order (a JSON array, whose text form Postgres keeps
-- stable) plus the previous event's digest, so editing, deleting or reordering any event breaks
-- every digest after it. Canonicalisation v1: change it only together with verify_consent_events.
create or replace function public.consent_event_digest(e public.consent_events) returns text
language sql immutable as $$
  select encode(sha256(convert_to(jsonb_build_array(
    'v1', e.id, e.seq, e.subject_type, e.subject_id, e.phone, e.email, e.notice_id, e.purpose_key,
    e.action, e.context, e.actor_type, e.source, e.form_source, host(e.observed_ip), e.ip_source,
    e.user_agent, e.submission_id, e.request_id, e.verification_method,
    to_char(e.recorded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    e.prev_sha256
  )::text, 'UTF8')), 'hex')
$$;

create or replace function public.consent_events_chain() returns trigger
language plpgsql as $$
begin
  -- one writer at a time, so two simultaneous submissions cannot both chain to the same event
  perform pg_advisory_xact_lock(hashtext('public.consent_events chain'));
  new.recorded_at := now();
  select c.event_sha256 into new.prev_sha256 from public.consent_events c order by c.seq desc limit 1;
  new.event_sha256 := public.consent_event_digest(new);
  return new;
end $$;

drop trigger if exists consent_events_chain on public.consent_events;
create trigger consent_events_chain before insert on public.consent_events
  for each row execute function public.consent_events_chain();

create or replace function public.forbid_consent_change() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('abroadroute.allow_erasure', true), '') <> 'on' then
    raise exception '% is append-only: % is not allowed', tg_table_name, tg_op using errcode = 'insufficient_privilege';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists consent_events_append_only on public.consent_events;
create trigger consent_events_append_only before update or delete on public.consent_events
  for each row execute function public.forbid_consent_change();

-- ---------- current permission ----------

-- The latest decision per person (number, else email) and purpose.
create or replace view public.consent_current as
select distinct on (coalesce(phone, lower(email)), purpose_key)
  coalesce(phone, lower(email)) as principal, phone, email, purpose_key, action,
  (action = 'grant') as permitted, recorded_at, id as event_id, subject_type, subject_id, notice_id
from public.consent_events
order by coalesce(phone, lower(email)), purpose_key, seq desc;

-- ---------- shared checks ----------

-- p_notice: { "version", "text", "document"? } as the server's copy in notices.ts. Refused unless
-- it is the active version and its wording (and agreement body, if any) matches exactly.
create or replace function public.consent_active_notice(p_notice jsonb) returns public.consent_notices
language plpgsql stable set search_path = public as $$
declare v public.consent_notices;
begin
  select * into v from public.consent_notices
  where version = p_notice->>'version' and retired_at is null and effective_at <= now();
  if not found then
    raise exception 'consent notice % is not active', p_notice->>'version' using errcode = 'P0001', hint = 'notice_inactive';
  end if;
  if v.exact_text is distinct from p_notice->>'text' or v.document_text is distinct from p_notice->>'document' then
    raise exception 'consent wording differs from notice %', v.version using errcode = 'P0001', hint = 'notice_mismatch';
  end if;
  return v;
end $$;

-- p_events: [{ "purpose", "action": "grant" | "deny" }], exactly one per purpose of the notice;
-- a required notice must grant every purpose.
create or replace function public.consent_check_decisions(v public.consent_notices, p_events jsonb) returns void
language plpgsql stable set search_path = public as $$
declare v_purposes text[];
begin
  select array_agg(k order by k) into v_purposes from jsonb_object_keys(v.purposes) k;
  if jsonb_typeof(p_events) <> 'array'
     or (select array_agg(e->>'purpose' order by e->>'purpose') from jsonb_array_elements(p_events) e) is distinct from v_purposes
     or exists (select 1 from jsonb_array_elements(p_events) e where e->>'action' not in ('grant', 'deny')) then
    raise exception 'consent decisions do not match notice %', v.version using errcode = 'P0001', hint = 'purposes_mismatch';
  end if;
  if v.required and exists (select 1 from jsonb_array_elements(p_events) e where e->>'action' <> 'grant') then
    raise exception 'notice % must be accepted', v.version using errcode = 'P0001', hint = 'consent_required';
  end if;
end $$;

-- ---------- submit_lead_with_consent: lead + consent events, all or nothing ----------

-- p_lead:   the leads row as JSON (column -> value); an unknown column is an error, never dropped.
-- p_notice: the lead-form notice (see consent_active_notice).
-- p_events: one decision per purpose of that notice.
-- p_meta:   { "ip", "ip_source", "user_agent", "request_id", "verification" }
-- Returns { "lead_id", "duplicate" }. A submission_id seen before returns the original lead with
-- duplicate = true and records nothing new.
create or replace function public.submit_lead_with_consent(p_lead jsonb, p_notice jsonb, p_events jsonb, p_meta jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_notice  public.consent_notices;
  v_lead_id uuid;
  v_sub     uuid := nullif(p_lead->>'submission_id', '')::uuid;
  v_cols    text;
  v_missing text[];
  v_event   jsonb;
begin
  if v_sub is not null then
    select id into v_lead_id from public.leads where submission_id = v_sub;
    if found then
      return jsonb_build_object('lead_id', v_lead_id, 'duplicate', true);
    end if;
  end if;

  v_notice := public.consent_active_notice(p_notice);
  perform public.consent_check_decisions(v_notice, p_events);

  -- insert exactly the columns given; a column the table lacks fails the whole submission
  select string_agg(quote_ident(k), ', ') into v_cols from jsonb_object_keys(p_lead) k;
  select array_agg(k) into v_missing from jsonb_object_keys(p_lead) k
  where not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'leads' and c.column_name = k);
  if v_missing is not null then
    raise exception 'leads has no column(s) %: run the pending migrations', v_missing using errcode = 'P0001', hint = 'missing_columns';
  end if;

  begin
    execute format('insert into public.leads (%s) select %s from jsonb_populate_record(null::public.leads, $1) returning id', v_cols, v_cols)
      into v_lead_id using p_lead;
  exception when unique_violation then
    -- the same submission arriving twice at once: the other one won
    select id into v_lead_id from public.leads where submission_id = v_sub;
    if v_lead_id is null then raise; end if;
    return jsonb_build_object('lead_id', v_lead_id, 'duplicate', true);
  end;

  for v_event in select * from jsonb_array_elements(p_events) loop
    insert into public.consent_events (
      subject_type, subject_id, phone, email, notice_id, purpose_key, action, actor_type, source, form_source,
      observed_ip, ip_source, user_agent, submission_id, request_id, verification_method, event_sha256
    ) values (
      'lead', v_lead_id, nullif(p_lead->>'phone', ''), nullif(p_lead->>'email', ''), v_notice.id,
      v_event->>'purpose', v_event->>'action', 'student', 'lead_form', p_lead->>'form_source',
      nullif(p_meta->>'ip', '')::inet, p_meta->>'ip_source', p_meta->>'user_agent', v_sub, p_meta->>'request_id',
      coalesce(nullif(p_meta->>'verification', ''), 'none'), ''
    );
  end loop;

  return jsonb_build_object('lead_id', v_lead_id, 'duplicate', false);
end $$;

-- ---------- record_consent: an account / partner / claim's decisions, all or nothing ----------

-- p_subject:   { "type", "id", "phone"?, "email"?, "actor", "source", "form_source"?,
--                "submission_id"?, "context"? }
-- p_decisions: [{ "notice": {version, text, document?}, "events": [{purpose, action}] }, ...]
-- p_meta:      { "ip", "ip_source", "user_agent", "request_id", "verification" }
-- Returns the number of events recorded (0 when this submission_id was recorded before).
create or replace function public.record_consent(p_subject jsonb, p_decisions jsonb, p_meta jsonb)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_subject uuid := (p_subject->>'id')::uuid;
  v_sub     uuid := nullif(p_subject->>'submission_id', '')::uuid;
  v_item    jsonb;
  v_notice  public.consent_notices;
  v_event   jsonb;
  v_count   integer := 0;
begin
  if v_sub is not null and exists (
    select 1 from public.consent_events where subject_id = v_subject and submission_id = v_sub
  ) then
    return 0;
  end if;
  if jsonb_typeof(p_decisions) <> 'array' or jsonb_array_length(p_decisions) = 0 then
    raise exception 'no consent decisions given' using errcode = 'P0001', hint = 'purposes_mismatch';
  end if;

  for v_item in select * from jsonb_array_elements(p_decisions) loop
    v_notice := public.consent_active_notice(v_item->'notice');
    perform public.consent_check_decisions(v_notice, v_item->'events');

    for v_event in select * from jsonb_array_elements(v_item->'events') loop
      insert into public.consent_events (
        subject_type, subject_id, phone, email, notice_id, purpose_key, action, context, actor_type, source,
        form_source, observed_ip, ip_source, user_agent, submission_id, request_id, verification_method, event_sha256
      ) values (
        p_subject->>'type', v_subject, nullif(p_subject->>'phone', ''), nullif(p_subject->>'email', ''), v_notice.id,
        v_event->>'purpose', v_event->>'action', coalesce(p_subject->'context', '{}'::jsonb), p_subject->>'actor',
        p_subject->>'source', p_subject->>'form_source',
        nullif(p_meta->>'ip', '')::inet, p_meta->>'ip_source', p_meta->>'user_agent', v_sub, p_meta->>'request_id',
        coalesce(nullif(p_meta->>'verification', ''), 'none'), ''
      );
      v_count := v_count + 1;
    end loop;
  end loop;

  return v_count;
end $$;

-- ---------- verify_consent_events: recompute the chain ----------

-- For each event of a person: does its stored digest still match its content, and does its
-- prev_sha256 still point at the digest of the event before it in the whole chain?
create or replace function public.verify_consent_events(p_phone text, p_email text default null)
returns table (id uuid, seq bigint, digest_ok boolean, chain_ok boolean)
language sql stable
set search_path = public
as $$
  select e.id, e.seq,
         e.event_sha256 = public.consent_event_digest(e) as digest_ok,
         e.prev_sha256 is not distinct from (select p.event_sha256 from public.consent_events p where p.seq < e.seq order by p.seq desc limit 1) as chain_ok
  from public.consent_events e
  where (p_phone is not null and e.phone = p_phone) or (p_email is not null and lower(e.email) = lower(p_email))
  order by e.seq
$$;

-- ---------- access: server only ----------

alter table public.consent_notices enable row level security;
alter table public.consent_events  enable row level security;
revoke all on public.consent_notices, public.consent_events, public.consent_current from anon, authenticated;
revoke all on sequence public.consent_events_seq_seq from anon, authenticated;
revoke all on function
  public.submit_lead_with_consent(jsonb, jsonb, jsonb, jsonb),
  public.record_consent(jsonb, jsonb, jsonb),
  public.verify_consent_events(text, text),
  public.consent_event_digest(public.consent_events),
  public.consent_active_notice(jsonb),
  public.consent_check_decisions(public.consent_notices, jsonb)
  from public, anon, authenticated;
