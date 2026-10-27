import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { phoneAccountEmail } from "@/lib/auth/phoneAccount";

/**
 * The auth user id of the student account registered with this 10-digit
 * WhatsApp number, or null if there is none. The admin API has no lookup
 * by email, so this asks for a recovery link (returned to us, never sent)
 * and reads the user off it.
 */
export async function findPhoneAccountUserId(
  mobile10: string,
): Promise<string | null> {
  const { data, error } = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email: phoneAccountEmail(mobile10),
  });
  if (error) {
    if (error.status === 404 || /not.?found/i.test(error.message)) return null;
    throw new Error(`Could not look up account: ${error.message}`);
  }
  return data?.user?.id ?? null;
}
