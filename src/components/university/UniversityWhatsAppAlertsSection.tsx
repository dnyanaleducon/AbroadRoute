"use client";

import { useCallback, useEffect, useState } from "react";
import { BellOff, Loader2, MessageCircle } from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";

/** Lets the university choose a WhatsApp number for inquiry and review alerts. */
export function UniversityWhatsAppAlertsSection() {
  const [current, setCurrent] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/university-portal/whatsapp-alerts", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) setCurrent(json.phone);
      else setError(json.error || "Failed to load WhatsApp alerts.");
    } catch {
      setError("Failed to load WhatsApp alerts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/university-portal/whatsapp-alerts", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({ phone, consent }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to save the number.");
      }
      setCurrent(json.phone);
      setPhone("");
      setConsent(false);
      setMessage(`WhatsApp alerts will go to ${json.phone}.`);
    } catch (err: any) {
      setError(err?.message || "Failed to save the number.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (!window.confirm("Stop WhatsApp alerts? Email alerts continue.")) return;
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/university-portal/whatsapp-alerts", {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to turn off alerts.");
      }
      setCurrent(null);
      setMessage("WhatsApp alerts are off.");
    } catch (err: any) {
      setError(err?.message || "Failed to turn off alerts.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs text-xs space-y-5">
      <div className="flex items-center gap-2.5 border-b border-ink-100 pb-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50">
          <MessageCircle className="h-4 w-4 text-[#D89A3E]" />
        </div>
        <div>
          <h3 className="text-sm font-black text-[#1D5A6C]">WhatsApp alerts</h3>
          <p className="text-[11px] text-ink-500">
            Get new student inquiries and our decisions on your courses and
            change requests on WhatsApp, as well as by email.
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-copper-200 bg-copper-50 px-3 py-2 font-semibold text-copper-700">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 font-semibold text-sage-800">
          {message}
        </p>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-ink-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </p>
      ) : (
        <>
          {current && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-ink-200 px-4 py-3">
              <span className="font-semibold text-ink-900">
                Alerts go to {current}
              </span>
              <button
                onClick={turnOff}
                disabled={busy}
                className="flex items-center gap-1 rounded-lg border border-ink-200 px-2 py-1 font-bold text-ink-600 hover:bg-copper-50 hover:text-copper-700 disabled:opacity-50 cursor-pointer"
              >
                <BellOff className="h-3 w-3" /> Turn off
              </button>
            </div>
          )}

          <form onSubmit={save} className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                aria-label="WhatsApp number with country code"
                className="flex-1 rounded-xl border border-ink-200 px-3 py-2 text-ink-900 font-semibold focus:border-[#1D5A6C] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !consent}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2 font-bold text-white hover:bg-[#103B47] disabled:opacity-50 cursor-pointer"
              >
                {busy && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D89A3E]" />
                )}
                {current ? "Change number" : "Turn on alerts"}
              </button>
            </div>
            <label className="flex items-start gap-2 text-[11px] text-ink-600">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5"
              />
              This number may receive AbroadRoute alerts about this
              university on WhatsApp. You can turn them off here at any time.
            </label>
          </form>
        </>
      )}
    </div>
  );
}
