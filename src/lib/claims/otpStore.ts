// ============================================================
// OTP store for university profile claims, in the `claim_otps` table
// (migration 0028), so codes survive restarts and work on serverless
// or multi-instance hosting. Only a hash of each code is stored.
// ============================================================

import { createHash, randomInt, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/lib/supabase/server";

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_ATTEMPTS = 5;

const hashCode = (code: string) =>
  createHash("sha256").update(code).digest("hex");

/** Codes are scoped to one email + university pair. */
export function otpKey(officialEmail: string, universityId: string): string {
  return `${officialEmail.trim().toLowerCase()}::${(universityId || "").trim().toLowerCase()}`;
}

async function purgeExpired() {
  await supabaseAdmin
    .from("claim_otps")
    .delete()
    .lte("expires_at", new Date().toISOString());
}

/** Issues a new code for `key`, replacing any pending one. */
export async function createOtp(
  key: string,
): Promise<{ code: string; expiresAt: number }> {
  await purgeExpired();

  // 6 digits from a cryptographic source, never leading-zero-trimmed.
  const code = String(randomInt(100000, 1000000));
  const expiresAt = Date.now() + OTP_TTL_MS;

  const { error } = await supabaseAdmin.from("claim_otps").upsert({
    key,
    code_hash: hashCode(code),
    expires_at: new Date(expiresAt).toISOString(),
    attempts: 0,
    created_at: new Date().toISOString(),
  });
  if (error) throw new Error(`Could not store verification code: ${error.message}`);

  return { code, expiresAt };
}

export type OtpResult =
  | { ok: true }
  | { ok: false; reason: "missing" | "expired" | "too_many_attempts" | "mismatch" };

export async function verifyOtp(
  key: string,
  submitted: string,
): Promise<OtpResult> {
  const { data: record, error } = await supabaseAdmin
    .from("claim_otps")
    .select("code_hash, expires_at, attempts")
    .eq("key", key)
    .maybeSingle();
  if (error) throw new Error(`Could not check verification code: ${error.message}`);
  if (!record) return { ok: false, reason: "missing" };

  const remove = () => supabaseAdmin.from("claim_otps").delete().eq("key", key);

  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await remove();
    return { ok: false, reason: "expired" };
  }

  if (record.attempts >= MAX_ATTEMPTS) {
    await remove();
    return { ok: false, reason: "too_many_attempts" };
  }

  const expected = Buffer.from(record.code_hash, "hex");
  const actual = Buffer.from(hashCode(String(submitted || "").trim()), "hex");
  if (!timingSafeEqual(expected, actual)) {
    await supabaseAdmin
      .from("claim_otps")
      .update({ attempts: record.attempts + 1 })
      .eq("key", key);
    return { ok: false, reason: "mismatch" };
  }

  // Single use.
  await remove();
  return { ok: true };
}
