"use client";

import { useCallback, useEffect, useState } from "react";
import { Crown, Loader2, Trash2, UserPlus, Users } from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";

interface Member {
  id: string;
  email: string;
  status: "invited" | "active";
  createdAt: string;
  acceptedAt: string | null;
}

interface TeamData {
  isOwner: boolean;
  currentEmail: string | null;
  ownerEmail: string | null;
  members: Member[];
}

interface Props {
  /** Called after leaving the team, so the portal can reload */
  onLeft?: () => void;
}

/** Owner invites and removes team members; members can see the team and leave. */
export function UniversityTeamSection({ onLeft }: Props) {
  const [team, setTeam] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/university-portal/team", {
        headers: await getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (json.success) setTeam(json);
      else setError(json.error || "Failed to load the team.");
    } catch {
      setError("Failed to load the team.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch("/api/university-portal/team", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await getAuthHeaders()),
        },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to send the invite.");
      }
      setTeam((prev) =>
        prev ? { ...prev, members: [...prev.members, json.member] } : prev,
      );
      setMessage(`Invite sent to ${json.member.email}.`);
      setEmail("");
    } catch (err: any) {
      setError(err?.message || "Failed to send the invite.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (m: Member, isSelf: boolean) => {
    const prompt = isSelf
      ? "Leave this university's team? You will lose access to the portal."
      : m.status === "invited"
        ? `Cancel the invite to ${m.email}?`
        : `Remove ${m.email} from the team?`;
    if (!window.confirm(prompt)) return;
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/university-portal/team/${m.id}`, {
        method: "DELETE",
        headers: await getAuthHeaders(),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to remove.");
      }
      if (isSelf) {
        onLeft?.();
        return;
      }
      setTeam((prev) =>
        prev
          ? { ...prev, members: prev.members.filter((x) => x.id !== m.id) }
          : prev,
      );
    } catch (err: any) {
      setError(err?.message || "Failed to remove.");
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs text-xs space-y-5">
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50">
          <Users className="h-4 w-4 text-[#EA5C2B]" />
        </div>
        <div>
          <h3 className="text-sm font-black text-[#102C57]">Team</h3>
          <p className="text-[11px] text-slate-500">
            People who can manage this portal. Team members can edit
            everything except the team; only the owner can invite or remove
            people.
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
          {error}
        </p>
      )}
      {message && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">
          {message}
        </p>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading team…
        </p>
      ) : team ? (
        <>
          {team.isOwner && (
            <form
              onSubmit={invite}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@university.edu"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-slate-900 font-semibold focus:border-[#102C57] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#102C57] px-4 py-2 font-bold text-white hover:bg-[#0c2242] disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EA5C2B]" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5 text-[#EA5C2B]" />
                )}
                Send Invite
              </button>
            </form>
          )}
          {team.isOwner && (
            <p className="-mt-3 text-[11px] text-slate-400">
              They get an email and join once they sign in with that address
              and confirm it.
            </p>
          )}

          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            <li className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2 font-semibold text-slate-900 break-all">
                <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                {team.ownerEmail ?? "Owner"}
              </span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                Owner
              </span>
            </li>
            {team.members.map((m) => {
              const isSelf = m.email === team.currentEmail;
              const canRemove = team.isOwner || isSelf;
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <span className="font-semibold text-slate-900 break-all">
                    {m.email}
                    {isSelf && (
                      <span className="ml-1 font-normal text-slate-400">(you)</span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {m.status === "active" ? "Member" : "Invited"}
                    </span>
                    {canRemove && (
                      <button
                        onClick={() => remove(m, isSelf)}
                        title={isSelf ? "Leave team" : "Remove"}
                        className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        {isSelf ? "Leave" : m.status === "invited" ? "Cancel" : "Remove"}
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {team.members.length === 0 && (
            <p className="text-slate-500">No team members yet.</p>
          )}
        </>
      ) : null}
    </div>
  );
}
