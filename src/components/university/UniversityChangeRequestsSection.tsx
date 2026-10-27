"use client";

import { useCallback, useEffect, useState } from "react";
import { FilePenLine, Loader2, Send, X } from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import {
  CHANGE_REQUEST_FIELDS,
  CHANGE_REQUEST_FIELD_LABELS,
  CHANGE_REQUEST_STATUS_LABELS,
  type ChangeRequestField,
  type ChangeRequestStatus,
  type UniversityChangeRequest,
} from "@/lib/universityChangeRequests";

const STATUS_STYLES: Record<ChangeRequestStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-rose-100 text-rose-700",
};

interface Props {
  /** Reloads the portal, e.g. after an approved name change */
  onChanged?: () => void;
}

/** Lets a university ask admins to change details it can't edit itself. */
export function UniversityChangeRequestsSection({ onChanged }: Props) {
  const [requests, setRequests] = useState<UniversityChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [field, setField] = useState<ChangeRequestField>("name");
  const [requestedValue, setRequestedValue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/university-portal/change-requests", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) setRequests(json.requests);
      else setError(json.error || "Failed to load change requests.");
    } catch {
      setError("Failed to load change requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/university-portal/change-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({
          field,
          requestedValue,
          reason: reason.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to send the request.");
      }
      setRequests((prev) => [json.request, ...prev]);
      setRequestedValue("");
      setReason("");
      setFormOpen(false);
    } catch (err: any) {
      setError(err?.message || "Failed to send the request.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: UniversityChangeRequest) => {
    if (!window.confirm("Cancel this change request?")) return;
    setError(null);
    try {
      const res = await fetch(`/api/university-portal/change-requests/${r.id}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to cancel the request.");
      }
      setRequests((prev) => prev.filter((x) => x.id !== r.id));
      onChanged?.();
    } catch (err: any) {
      setError(err?.message || "Failed to cancel the request.");
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs text-xs">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="text-base font-black text-[#102C57] flex items-center gap-2">
            <FilePenLine className="h-4 w-4 text-[#EA5C2B]" />
            Change Requests
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Your name, city and country are locked. Ask our team to change
            them here.
          </p>
        </div>
        {!formOpen && (
          <button
            onClick={() => setFormOpen(true)}
            className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer shrink-0"
          >
            Request a Change →
          </button>
        )}
      </div>

      {error && (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
          {error}
        </p>
      )}

      {formOpen && (
        <form
          onSubmit={submit}
          className="mt-4 space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                What to Change
              </label>
              <select
                value={field}
                onChange={(e) => setField(e.target.value as ChangeRequestField)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 font-semibold focus:border-[#102C57] focus:outline-none"
              >
                {CHANGE_REQUEST_FIELDS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                {field === "other" ? "What Should Change" : "New Value"}
              </label>
              <input
                type="text"
                required
                maxLength={500}
                value={requestedValue}
                onChange={(e) => setRequestedValue(e.target.value)}
                placeholder={
                  field === "name"
                    ? "Official university name"
                    : field === "city"
                      ? "City of your main campus"
                      : field === "country"
                        ? "Country"
                        : "Describe the change"
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 font-semibold focus:border-[#102C57] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Reason (optional)
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. The university was renamed in 2025; see our official website."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:border-[#102C57] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 rounded-xl bg-[#102C57] px-4 py-2 font-bold text-white hover:bg-[#0c2242] disabled:opacity-50 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA5C2B]" />
              ) : (
                <Send className="h-3.5 w-3.5 text-[#EA5C2B]" />
              )}
              Send Request
            </button>
          </div>
        </form>
      )}

      <div className="mt-4">
        {loading ? (
          <p className="flex items-center gap-2 text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
          </p>
        ) : requests.length === 0 ? (
          <p className="text-slate-500">No change requests yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {requests.map((r) => (
              <li
                key={r.id}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {CHANGE_REQUEST_FIELD_LABELS[r.field]}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[r.status]}`}
                    >
                      {CHANGE_REQUEST_STATUS_LABELS[r.status]}
                    </span>
                  </div>
                  <p className="mt-0.5 text-slate-600 break-words">
                    {r.currentValue && (
                      <>
                        <span className="line-through text-slate-400">
                          {r.currentValue}
                        </span>{" "}
                        →{" "}
                      </>
                    )}
                    <span className="font-semibold">{r.requestedValue}</span>
                  </p>
                  {r.adminNote && (
                    <p className="mt-1 text-[11px] text-slate-500 whitespace-pre-line">
                      <strong>Note from our team:</strong> {r.adminNote}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Sent {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                {r.status === "pending" && (
                  <button
                    onClick={() => cancel(r)}
                    className="flex items-center gap-1 self-start rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Cancel
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
