import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { sendDeadlineReminderWhatsApp } from "@/lib/whatsapp/templates";

// ============================================================
// Daily WhatsApp deadline reminders for students who opted in at sign-up
// (SIGNUP_UPDATES_NOTICE, purpose WHATSAPP_UPDATES, latest decision a
// grant). Each gets the deadlines of the universities on their
// shortlist, plus country-wide deadlines for those universities'
// countries, REMIND_DAYS days before. whatsapp_reminder_log
// (migration 0042) makes every reminder go out at most once.
// ============================================================

const REMIND_DAYS = [30, 7, 1];
/** Most messages one run sends; the rest wait for the next run */
const MAX_SENDS_PER_RUN = 300;
const CHUNK = 200;

type Deadline = {
  id: string;
  university_id: string | null;
  country_id: string;
  deadline_type: string;
  round_name: string | null;
  intake_term: string;
  intake_year: number;
  deadline_date: string;
};

/** Today's date in India plus `days`, as YYYY-MM-DD. */
function istDate(days: number): string {
  const ist = new Date(Date.now() + 5.5 * 3600_000 + days * 86_400_000);
  return ist.toISOString().slice(0, 10);
}

function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

const chunks = <T,>(items: T[]) =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) =>
    items.slice(i * CHUNK, (i + 1) * CHUNK),
  );

export type ReminderRunResult = {
  optedIn: number;
  sent: number;
  failed: number;
  skippedAlreadySent: number;
  capped: boolean;
};

export async function sendDeadlineReminders(): Promise<ReminderRunResult> {
  const result: ReminderRunResult = {
    optedIn: 0,
    sent: 0,
    failed: 0,
    skippedAlreadySent: 0,
    capped: false,
  };

  // 1. Students whose latest WHATSAPP_UPDATES decision is a grant
  const { data: consents, error: consentErr } = await supabaseAdmin
    .from("consent_current")
    .select("phone, subject_type, subject_id")
    .eq("purpose_key", "WHATSAPP_UPDATES")
    .eq("permitted", true)
    .eq("subject_type", "account")
    .not("phone", "is", null);
  if (consentErr) throw new Error(`Opt-in lookup failed: ${consentErr.message}`);
  const phoneByUser = new Map<string, string>();
  for (const c of consents ?? []) phoneByUser.set(c.subject_id, c.phone);
  result.optedIn = phoneByUser.size;
  if (!phoneByUser.size) return result;

  // 2. Their shortlisted universities
  const shortlists: { user_id: string; university_slug: string }[] = [];
  for (const ids of chunks([...phoneByUser.keys()])) {
    const { data, error } = await supabaseAdmin
      .from("student_shortlists")
      .select("user_id, university_slug")
      .in("user_id", ids);
    if (error) throw new Error(`Shortlist lookup failed: ${error.message}`);
    shortlists.push(...(data ?? []));
  }
  if (!shortlists.length) return result;

  const unis = new Map<string, { id: string; name: string; country_id: string | null }>();
  for (const slugs of chunks([...new Set(shortlists.map((s) => s.university_slug))])) {
    const { data, error } = await supabaseAdmin
      .from("universities")
      .select("id, name, slug, country_id")
      .in("slug", slugs);
    if (error) throw new Error(`University lookup failed: ${error.message}`);
    for (const u of data ?? []) unis.set(u.slug, u);
  }

  // 3. Deadlines falling exactly REMIND_DAYS days from today
  const dates = REMIND_DAYS.map(istDate);
  const daysByDate = new Map(REMIND_DAYS.map((d) => [istDate(d), d]));
  const uniIds = [...new Set([...unis.values()].map((u) => u.id))];
  const countryIds = [
    ...new Set([...unis.values()].map((u) => u.country_id).filter(Boolean)),
  ] as string[];

  const deadlines: Deadline[] = [];
  const select =
    "id, university_id, country_id, deadline_type, round_name, intake_term, intake_year, deadline_date";
  for (const ids of chunks(uniIds)) {
    const { data, error } = await supabaseAdmin
      .from("application_deadlines")
      .select(select)
      .eq("is_active", true)
      .eq("is_rolling", false)
      .in("deadline_date", dates)
      .in("university_id", ids);
    if (error) throw new Error(`Deadline lookup failed: ${error.message}`);
    deadlines.push(...((data ?? []) as Deadline[]));
  }
  if (countryIds.length) {
    const { data, error } = await supabaseAdmin
      .from("application_deadlines")
      .select(select)
      .eq("is_active", true)
      .eq("is_rolling", false)
      .in("deadline_date", dates)
      .is("university_id", null)
      .in("country_id", countryIds);
    if (error) throw new Error(`Deadline lookup failed: ${error.message}`);
    deadlines.push(...((data ?? []) as Deadline[]));
  }
  if (!deadlines.length) return result;

  // 4. One reminder per student, university, deadline and reminder day
  for (const s of shortlists) {
    const phone = phoneByUser.get(s.user_id);
    const uni = unis.get(s.university_slug);
    if (!phone || !uni) continue;

    const relevant = deadlines.filter((d) =>
      d.university_id
        ? d.university_id === uni.id
        : d.country_id === uni.country_id,
    );
    for (const d of relevant) {
      if (result.sent + result.failed >= MAX_SENDS_PER_RUN) {
        result.capped = true;
        return result;
      }
      const days = daysByDate.get(d.deadline_date)!;
      const dedupeKey = `${d.id}:${uni.id}:${phone}:${days}`;

      // Claim the reminder first: a second run (or a retry) finds it taken
      const { data: logRow, error: logErr } = await supabaseAdmin
        .from("whatsapp_reminder_log")
        .insert({ dedupe_key: dedupeKey, phone, deadline_id: d.id })
        .select("id")
        .single();
      if (logErr) {
        if (logErr.code === "23505") {
          result.skippedAlreadySent++;
          continue;
        }
        throw new Error(`Reminder log failed: ${logErr.message}`);
      }

      try {
        const waId = await sendDeadlineReminderWhatsApp(phone, {
          what: d.round_name
            ? `${d.deadline_type} (${d.round_name})`
            : d.deadline_type,
          universityName: uni.name,
          intake: `${d.intake_term} ${d.intake_year}`,
          when: days === 1 ? "tomorrow" : `in ${days} days`,
          date: formatDate(d.deadline_date),
        });
        await supabaseAdmin
          .from("whatsapp_reminder_log")
          .update({ status: "sent", wa_message_id: waId, updated_at: new Date().toISOString() })
          .eq("id", logRow.id);
        result.sent++;
      } catch (err: any) {
        console.error("Deadline reminder WhatsApp failed:", err);
        await supabaseAdmin
          .from("whatsapp_reminder_log")
          .update({
            status: "failed",
            error: String(err?.message ?? err).slice(0, 500),
            updated_at: new Date().toISOString(),
          })
          .eq("id", logRow.id);
        result.failed++;
      }
    }
  }
  return result;
}
