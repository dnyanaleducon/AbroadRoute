import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

// Fixed-window rate limiter backed by the `rate_limits` table and the
// `rate_limit_hit` function (migration 0030), so limits hold across
// restarts and server instances. If that call fails (e.g. before the
// migration runs) it falls back to counting in this server's memory.

const globalForLimits = globalThis as unknown as {
  __rateLimits?: Map<string, { count: number; resetAt: number }>;
};
const windows =
  globalForLimits.__rateLimits ?? new Map<string, { count: number; resetAt: number }>();
globalForLimits.__rateLimits = windows;

function memoryRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (windows.size > 10_000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

/** Counts one hit for `key`; false once `limit` hits happen within `windowMs`. */
export async function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): Promise<boolean> {
  const { data, error } = await supabaseAdmin.rpc("rate_limit_hit", {
    p_key: key,
    p_limit: limit,
    p_window_ms: windowMs,
  });
  if (error || typeof data !== "boolean") {
    console.warn("rate_limit_hit failed, using in-memory limit:", error?.message);
    return memoryRateLimit(key, limit, windowMs);
  }
  return data;
}
