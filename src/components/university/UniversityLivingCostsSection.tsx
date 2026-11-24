"use client";

import { useCallback, useEffect, useState } from "react";
import { FilePenLine, Home, Loader2, Send, X } from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/utils";
import { NotProvided } from "@/components/tools/NotProvided";
import {
  CHANGE_REQUEST_STATUS_LABELS,
  LIVING_COST_FIELDS,
  type ChangeRequestStatus,
  type LivingCostsSuggestion,
  type UniversityChangeRequest,
} from "@/lib/universityChangeRequests";
import type { CityLivingCosts } from "@/types";

interface Props {
  /** The university's city costs; null when no city is on file */
  city: CityLivingCosts | null;
}

type CostKey = keyof LivingCostsSuggestion;

const STATUS_STYLES: Record<ChangeRequestStatus, string> = {
  pending: "bg-gold-100 text-gold-800",
  approved: "bg-sage-100 text-sage-800",
  rejected: "bg-copper-100 text-copper-700",
};

const toInput = (v: number | null | undefined) =>
  v === null || v === undefined ? "" : String(v);

/**
 * The city's living costs (managed per city by the admins), plus a form
 * to suggest updated figures. Approved suggestions update the city.
 */
export function UniversityLivingCostsSection({ city }: Props) {
  const monthlyTotal = LIVING_COST_FIELDS.reduce(
    (sum, f) => sum + (city?.[f.key] ?? 0),
    0,
  );

  const [requests, setRequests] = useState<UniversityChangeRequest[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState<Record<CostKey, string>>({
    accommodationMonthly: "",
    foodMonthly: "",
    transportMonthly: "",
    miscMonthly: "",
  });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/university-portal/change-requests", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setRequests(
          (json.requests as UniversityChangeRequest[]).filter(
            (r) => r.field === "living_costs",
          ),
        );
      }
    } catch {
      // The list is secondary; the form still works
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pending = requests.find((r) => r.status === "pending");

  const openForm = () => {
    // Start from the current figures so only what's wrong needs changing
    setValues({
      accommodationMonthly: toInput(city?.accommodationMonthly),
      foodMonthly: toInput(city?.foodMonthly),
      transportMonthly: toInput(city?.transportMonthly),
      miscMonthly: toInput(city?.miscMonthly),
    });
    setReason("");
    setError(null);
    setMessage(null);
    setFormOpen(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const livingCosts = {} as LivingCostsSuggestion;
    for (const f of LIVING_COST_FIELDS) {
      const raw = values[f.key].trim();
      const n = Number(raw);
      if (raw !== "" && (!Number.isInteger(n) || n < 0)) {
        setError(`${f.label} must be a whole number of rupees.`);
        return;
      }
      livingCosts[f.key] = raw === "" ? null : n;
    }
    if (LIVING_COST_FIELDS.every((f) => livingCosts[f.key] === (city?.[f.key] ?? null))) {
      setError("Change at least one figure before sending.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/university-portal/change-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          field: "living_costs",
          livingCosts,
          reason: reason.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to send your suggestion.");
      }
      setRequests((prev) => [json.request, ...prev]);
      setFormOpen(false);
      setMessage("Thanks! Our team will review your suggestion.");
    } catch (err: any) {
      setError(err?.message || "Failed to send your suggestion.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: UniversityChangeRequest) => {
    if (!window.confirm("Cancel this suggestion?")) return;
    setError(null);
    try {
      const res = await fetch(`/api/university-portal/change-requests/${r.id}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to cancel.");
      }
      setRequests((prev) => prev.filter((x) => x.id !== r.id));
    } catch (err: any) {
      setError(err?.message || "Failed to cancel.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs text-xs space-y-5">
        <div className="flex flex-col gap-3 border-b border-ink-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50">
              <Home className="h-4 w-4 text-[#D89A3E]" />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#1D5A6C]">
                Student Living Costs
              </h3>
              <p className="text-[11px] text-ink-500">
                Typical monthly costs in {city ? city.cityName : "your city"},
                in INR. They appear on your profile and are used by the Cost
                Calculator. The AbroadRoute team keeps them for each city; if
                they look wrong, suggest an update.
              </p>
            </div>
          </div>
          {city && !formOpen && (
            <button
              onClick={openForm}
              disabled={Boolean(pending)}
              title={pending ? "You already have a suggestion waiting for review" : undefined}
              className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2 font-bold text-[#1D5A6C] hover:bg-ink-50 disabled:opacity-50 cursor-pointer"
            >
              <FilePenLine className="h-3.5 w-3.5 text-[#D89A3E]" />
              {pending ? "Suggestion Pending" : "Suggest an Update"}
            </button>
          )}
        </div>

        {message && (
          <p className="rounded-xl border border-sage-200 bg-sage-50 px-3 py-2 font-semibold text-sage-800">
            {message}
          </p>
        )}
        {error && (
          <p className="rounded-xl border border-copper-200 bg-copper-50 px-3 py-2 font-semibold text-copper-700">
            {error}
          </p>
        )}

        {city ? (
          formOpen ? (
            <form onSubmit={submit} className="space-y-4">
              <p className="text-ink-600">
                Correct the figures that are wrong for {city.cityName}. Leave a
                field blank if you don&apos;t know it.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {LIVING_COST_FIELDS.map((f) => (
                  <div key={f.key}>
                    <label
                      htmlFor={`living-${f.key}`}
                      className="mb-1 block font-bold text-ink-700"
                    >
                      {f.label} (INR / month)
                    </label>
                    <input
                      id={`living-${f.key}`}
                      type="number"
                      min={0}
                      step={1}
                      value={values[f.key]}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-ink-200 px-3 py-2 text-ink-900 font-semibold focus:border-[#1D5A6C] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-ink-400">
                      Now:{" "}
                      {city[f.key] !== null
                        ? `${formatCurrency(city[f.key] as number)}/month`
                        : "not set"}
                    </p>
                  </div>
                ))}
              </div>
              <div>
                <label
                  htmlFor="living-reason"
                  className="mb-1 block font-bold text-ink-700"
                >
                  Source or reason (optional)
                </label>
                <textarea
                  id="living-reason"
                  rows={2}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Our 2026 accommodation guide lists student rooms from ₹60,000/month."
                  className="w-full rounded-xl border border-ink-200 px-3 py-2 text-ink-900 focus:border-[#1D5A6C] focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-xl border border-ink-200 px-4 py-2 font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded-xl bg-[#1D5A6C] px-4 py-2 font-bold text-white hover:bg-[#103B47] disabled:opacity-50 cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D89A3E]" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-[#D89A3E]" />
                  )}
                  Send Suggestion
                </button>
              </div>
            </form>
          ) : (
            <>
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {LIVING_COST_FIELDS.map((f) => (
                  <div key={f.key}>
                    <dt className="font-bold text-ink-700 mb-1">{f.label}</dt>
                    <dd className="text-ink-800">
                      {city[f.key] !== null ? (
                        `${formatCurrency(city[f.key] as number)} / month`
                      ) : (
                        <NotProvided />
                      )}
                    </dd>
                  </div>
                ))}
              </dl>

              <p className="border-t border-ink-100 pt-4 text-ink-600">
                Estimated monthly total:{" "}
                <strong className="text-[#1D5A6C]">
                  {monthlyTotal > 0 ? formatCurrency(monthlyTotal) : "Not set"}
                </strong>
                {city.bufferPercentage ? (
                  <span className="text-ink-400">
                    {" "}
                    (the calculator adds a {city.bufferPercentage}% buffer)
                  </span>
                ) : null}
              </p>
            </>
          )
        ) : (
          <p className="text-ink-600">
            No city is linked to your university yet, so no living costs are
            shown. Send a City change request from your Overview tab.
          </p>
        )}
      </div>

      {requests.length > 0 && (
        <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs text-xs">
          <h3 className="text-sm font-black text-[#1D5A6C]">Your Suggestions</h3>
          <ul className="mt-3 divide-y divide-ink-100">
            {requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[r.status]}`}
                    >
                      {CHANGE_REQUEST_STATUS_LABELS[r.status]}
                    </span>
                    <span className="text-[11px] text-ink-400">
                      Sent {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-ink-800 break-words">
                    {r.requestedValue}
                  </p>
                  {r.adminNote && (
                    <p className="mt-1 text-[11px] text-ink-500 whitespace-pre-line">
                      <strong>Note from our team:</strong> {r.adminNote}
                    </p>
                  )}
                </div>
                {r.status === "pending" && (
                  <button
                    onClick={() => cancel(r)}
                    className="flex items-center gap-1 self-start rounded-lg border border-ink-200 px-2.5 py-1 font-bold text-ink-600 hover:bg-ink-50 cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Cancel
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
