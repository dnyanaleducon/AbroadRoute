import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * The WhatsApp number a university opted in for alerts from its portal
 * (supabase/migrations/0042) and its name, or null when it hasn't. Never
 * throws: a missing table or lookup error just means no WhatsApp alert.
 */
export async function universityAlertWhatsApp(
  universityId: string,
): Promise<{ phone: string; universityName: string } | null> {
  const { data, error } = await supabaseAdmin
    .from("university_whatsapp_alerts")
    .select("phone, universities(name)")
    .eq("university_id", universityId)
    .maybeSingle();
  if (error) {
    console.error("University WhatsApp alert lookup failed:", error.message);
    return null;
  }
  const uni = (data as any)?.universities;
  const universityName = (Array.isArray(uni) ? uni[0]?.name : uni?.name) as
    | string
    | undefined;
  return data?.phone && universityName
    ? { phone: data.phone, universityName }
    : null;
}
