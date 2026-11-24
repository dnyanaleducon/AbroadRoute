"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FilePenLine,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import {
  CHANGE_REQUEST_FIELD_LABELS,
  CHANGE_REQUEST_STATUS_LABELS,
  type ChangeRequestStatus,
  type UniversityChangeRequest,
} from "@/lib/universityChangeRequests";

const STATUS_STYLES: Record<ChangeRequestStatus, string> = {
  pending: "bg-gold-100 text-gold-800",
  approved: "bg-sage-100 text-sage-800",
  rejected: "bg-copper-100 text-copper-700",
};

const FILTERS: { value: ChangeRequestStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

interface Props {
  /** Called after a review so the tab badge can refresh */
  onReviewed?: () => void;
}

export function AdminChangeRequestsTab({ onReviewed }: Props) {
  const [requests, setRequests] = useState<UniversityChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<ChangeRequestStatus | "all">("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/change-requests", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const data = await res.json();
      if (data.success) setRequests(data.requests);
      else setStatusMessage({ type: "error", text: data.error });
    } catch {
      setStatusMessage({ type: "error", text: "Failed to load change requests" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(
    () => requests.filter((r) => filter === "all" || r.status === filter),
    [requests, filter],
  );

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: requests.length };
    for (const r of requests) out[r.status] = (out[r.status] ?? 0) + 1;
    return out;
  }, [requests]);

  const review = async (
    r: UniversityChangeRequest,
    status: "approved" | "rejected",
  ) => {
    const adminNote = (notes[r.id] ?? "").trim() || null;
    if (status === "rejected" && !adminNote) {
      setStatusMessage({
        type: "error",
        text: "Add a note explaining why, so the university knows what to do.",
      });
      return;
    }
    if (
      status === "approved" &&
      r.field !== "name" &&
      r.field !== "living_costs" &&
      !window.confirm(
        `Have you already made this change in the Universities tab?\n\n${CHANGE_REQUEST_FIELD_LABELS[r.field]}: ${r.requestedValue}\n\nApproving only marks the request as done and emails the university.`,
      )
    ) {
      return;
    }
    setBusyId(r.id);
    try {
      const res = await fetch(`/api/admin/change-requests/${r.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({ status, adminNote }),
      });
      const data = await res.json();
      if (!data.success) {
        setStatusMessage({ type: "error", text: data.error });
        return;
      }
      setRequests((prev) => prev.map((x) => (x.id === r.id ? data.request : x)));
      setStatusMessage({
        type: "success",
        text:
          status === "approved"
            ? r.field === "name"
              ? `Renamed to "${r.requestedValue}".`
              : r.field === "living_costs"
                ? "City living costs updated. Every university in that city now shows them."
                : "Marked as done. The university has been notified."
            : "Request rejected. The university can see your note.",
      });
      onReviewed?.();
    } catch {
      setStatusMessage({ type: "error", text: "Failed to review request" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {statusMessage && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold ${
            statusMessage.type === "success"
              ? "border-sage-200 bg-sage-50 text-sage-800"
              : "border-copper-200 bg-copper-50 text-copper-700"
          }`}
        >
          <div className="flex items-start gap-2">
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-ink-400 hover:text-ink-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-ink-100 pb-4 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amethyst-50 text-amethyst-700">
              <FilePenLine className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-ink-900">
                Change Requests
              </h3>
              <p className="text-[11px] text-ink-500">
                Changes universities asked for to details they can&apos;t edit.
                Approving a name change renames the university, and approving
                living costs updates its city (for every university there).
                Make city, country and other changes in the Universities tab
                first, then approve.
              </p>
            </div>
          </div>
          <button
            onClick={load}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-ink-200 px-4 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-50 cursor-pointer shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setFilter(f.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                filter === f.value
                  ? "bg-[#1D5A6C] text-white"
                  : "bg-ink-100 text-ink-600 hover:bg-ink-200"
              }`}
            >
              {f.label} ({counts[f.value] ?? 0})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-ink-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading change requests…
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-ink-50 py-12 text-center text-xs text-ink-500">
            No {filter === "all" ? "" : `${filter} `}change requests.
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-ink-200 p-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink-900">
                        {r.universityName ?? "Unknown university"}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[r.status]}`}
                      >
                        {CHANGE_REQUEST_STATUS_LABELS[r.status]}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-ink-700">
                      {CHANGE_REQUEST_FIELD_LABELS[r.field]}
                    </p>
                    <p className="mt-0.5 text-ink-600 break-words">
                      {r.currentValue && (
                        <>
                          <span className="line-through text-ink-400">
                            {r.currentValue}
                          </span>{" "}
                          →{" "}
                        </>
                      )}
                      <span className="font-semibold text-ink-900">
                        {r.requestedValue}
                      </span>
                    </p>
                    {r.reason && (
                      <p className="mt-2 whitespace-pre-line text-ink-600">
                        {r.reason}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-ink-400">
                      Sent {new Date(r.createdAt).toLocaleDateString()}
                    </p>
                    {r.status !== "pending" && r.adminNote && (
                      <p className="mt-1 text-[11px] text-ink-500">
                        <strong>Your note:</strong> {r.adminNote}
                      </p>
                    )}
                  </div>

                  {r.status === "pending" && (
                    <div className="w-full lg:w-72 shrink-0 space-y-2">
                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={notes[r.id] ?? ""}
                        onChange={(e) =>
                          setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Note to the university (required to reject)"
                        className="w-full rounded-xl border border-ink-200 px-3 py-2 text-xs text-ink-900 placeholder-ink-400 focus:border-[#1D5A6C] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => review(r, "approved")}
                          disabled={busyId === r.id}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sage-600 px-3 py-2 font-bold text-white hover:bg-sage-700 disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          {r.field === "name"
                            ? "Approve & Rename"
                            : r.field === "living_costs"
                              ? "Approve & Update City"
                              : "Mark Done"}
                        </button>
                        <button
                          onClick={() => review(r, "rejected")}
                          disabled={busyId === r.id}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-copper-200 bg-copper-50 px-3 py-2 font-bold text-copper-700 hover:bg-copper-100 disabled:opacity-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
