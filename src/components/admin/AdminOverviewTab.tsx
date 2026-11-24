"use client";

import { useEffect, useState } from "react";
import {
  Users,
  IndianRupee,
  Globe2,
  ShieldAlert,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  Building2,
  BookOpen,
  Clock,
  Activity,
  AlertCircle,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/supabase/client";
import { formatINRExact } from "@/lib/utils";
import type { LeadStats } from "@/lib/leadStats";

interface AdminOverviewTabProps {
  countriesCount: number;
  universitiesCount: number;
  programsCount: number;
  pendingClaimsCount: number;
  onNavigateTab: (tabId: string) => void;
  claimsList: any[];
}

export function AdminOverviewTab({
  countriesCount,
  universitiesCount,
  programsCount,
  pendingClaimsCount,
  onNavigateTab,
  claimsList,
}: AdminOverviewTabProps) {
  // null while loading or when it fails
  const [leadStats, setLeadStats] = useState<LeadStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin/leads/stats", {
          headers: await getAuthHeaders(),
          cache: "no-store",
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.success) setLeadStats(data.stats);
        else setStatsFailed(true);
      } catch {
        if (!cancelled) setStatsFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const verifiedPct =
    leadStats && leadStats.totalLeads > 0
      ? Math.round((leadStats.phoneVerified / leadStats.totalLeads) * 100)
      : 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Operational Metrics */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div
          onClick={() => onNavigateTab("leads")}
          className="rounded-2xl border border-ink-200 bg-white p-5 shadow-xs hover:border-ink-300 hover:shadow-md transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-ink-500">
              <Users className="h-4 w-4 text-[#1D5A6C]" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Total Leads
              </span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-[#1D5A6C] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-3 text-3xl font-black text-[#1D5A6C]">
            {leadStats ? leadStats.totalLeads.toLocaleString("en-IN") : "—"}
          </p>
          <span className="text-[11px] text-ink-500">
            {leadStats
              ? `${leadStats.phoneVerified.toLocaleString("en-IN")} phone verified (${verifiedPct}%)`
              : "Loading…"}
          </span>
        </div>

        <div
          onClick={() => onNavigateTab("leads")}
          className="rounded-2xl border border-ink-200 bg-white p-5 shadow-xs hover:border-ink-300 hover:shadow-md transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-ink-500">
              <IndianRupee className="h-4 w-4 text-sage-600" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Wallet Balance
              </span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-sage-600 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-3 text-3xl font-black text-sage-700">
            {leadStats ? formatINRExact(leadStats.walletBalanceINR) : "—"}
          </p>
          <span className="text-[11px] text-ink-500">
            {leadStats
              ? `Prepaid across ${leadStats.walletCount} B2B wallet${leadStats.walletCount === 1 ? "" : "s"}`
              : "Loading…"}
          </span>
        </div>

        <div
          onClick={() => onNavigateTab("universities")}
          className="rounded-2xl border border-ink-200 bg-white p-5 shadow-xs hover:border-ink-300 hover:shadow-md transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-ink-500">
              <Globe2 className="h-4 w-4 text-[#D89A3E]" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Catalog Coverage
              </span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-[#D89A3E] transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-3 text-3xl font-black text-[#1D5A6C]">
            {universitiesCount} Unis
          </p>
          <span className="text-[11px] text-ink-500">
            Across {countriesCount} Global Destinations
          </span>
        </div>

        <div
          onClick={() => onNavigateTab("claims")}
          className="rounded-2xl border border-ink-200 bg-white p-5 shadow-xs hover:border-ink-300 hover:shadow-md transition cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-ink-500">
              <ShieldCheck className="h-4 w-4 text-amethyst-600" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Pending Claims
              </span>
            </div>
            <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-amethyst-600 transition-transform group-hover:translate-x-0.5" />
          </div>
          <p className="mt-3 text-3xl font-black text-amethyst-700">
            {pendingClaimsCount}
          </p>
          <span className="text-[11px] text-ink-500">
            Requires verification review
          </span>
        </div>
      </div>

      {/* Quick Access Modules */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Claims Preview */}
        <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#D89A3E]" />
                <h3 className="text-sm font-black text-[#1D5A6C]">
                  University Claims Queue
                </h3>
              </div>
              <span className="rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-bold text-gold-800">
                {pendingClaimsCount} Pending
              </span>
            </div>
            <p className="mt-3 text-xs text-ink-600">
              Institutional administrators submit proof of representation.
              Manage verification requests and grant portal access.
            </p>
            <div className="mt-4 space-y-2">
              {claimsList.slice(0, 3).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-xl bg-ink-50 p-2.5 text-xs"
                >
                  <div>
                    <span className="font-bold text-ink-800">
                      {c.universityName}
                    </span>
                    <p className="text-[10px] text-ink-500">
                      {c.officialEmail}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.status === "approved" || c.status === "verified"
                        ? "bg-sage-100 text-sage-800"
                        : "bg-gold-100 text-gold-800"
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <button
            onClick={() => onNavigateTab("claims")}
            className="mt-5 flex items-center justify-center gap-1.5 w-full rounded-xl bg-[#1D5A6C] py-2.5 text-xs font-bold text-white hover:bg-[#103B47] transition cursor-pointer"
          >
            <span>Open Claims Management</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Catalog Highlights */}
        <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-[#1D5A6C]" />
                <h3 className="text-sm font-black text-[#1D5A6C]">
                  Institutional Directory
                </h3>
              </div>
              <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-bold text-ink-600">
                {universitiesCount} Listed
              </span>
            </div>
            <p className="mt-3 text-xs text-ink-600">
              Manage real-time global university criteria, QS rankings, minimum
              IELTS bands, INR tuition fee ranges, and post-study work periods.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-xl border border-ink-100 bg-ink-50 p-3">
                <p className="text-xl font-black text-[#1D5A6C]">
                  {countriesCount}
                </p>
                <p className="text-[10px] font-medium text-ink-500">
                  Destinations
                </p>
              </div>
              <div className="rounded-xl border border-ink-100 bg-ink-50 p-3">
                <p className="text-xl font-black text-[#1D5A6C]">
                  {programsCount}
                </p>
                <p className="text-[10px] font-medium text-ink-500">
                  Streams
                </p>
              </div>
            </div>
          </div>
          <button
            onClick={() => onNavigateTab("universities")}
            className="mt-5 flex items-center justify-center gap-1.5 w-full rounded-xl border border-ink-200 bg-ink-50 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-100 transition cursor-pointer"
          >
            <span>Manage Universities Catalog</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Lead Engine Summary */}
        <div className="rounded-2xl border border-ink-200 bg-white p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div className="flex items-center gap-2">
                <Activity className="h-5 w-5 text-sage-600" />
                <h3 className="text-sm font-black text-[#1D5A6C]">
                  Lead Engine Summary
                </h3>
              </div>
              {/* Reflects whether the stats request reached the database */}
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold flex items-center gap-1 ${
                  statsFailed
                    ? "bg-copper-100 text-copper-700"
                    : leadStats
                      ? "bg-sage-100 text-sage-800"
                      : "bg-ink-100 text-ink-600"
                }`}
              >
                {statsFailed ? (
                  <>
                    <AlertCircle className="h-3 w-3" /> Database unreachable
                  </>
                ) : leadStats ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Database connected
                  </>
                ) : (
                  "Checking…"
                )}
              </span>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              {[
                {
                  label: "Phone-verified leads",
                  value: leadStats
                    ? `${leadStats.phoneVerified.toLocaleString("en-IN")} of ${leadStats.totalLeads.toLocaleString("en-IN")}`
                    : "—",
                },
                {
                  label: "Deliveries to agencies",
                  value: leadStats
                    ? leadStats.deliveries.toLocaleString("en-IN")
                    : "—",
                },
                {
                  label: "Delivery revenue",
                  value: leadStats
                    ? formatINRExact(leadStats.deliveryRevenueINR)
                    : "—",
                },
                {
                  label: "Buyer wallets",
                  value: leadStats
                    ? leadStats.walletCount.toLocaleString("en-IN")
                    : "—",
                },
              ].map((row, i, rows) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between ${i < rows.length - 1 ? "border-b border-ink-50 pb-2" : ""}`}
                >
                  <span className="text-ink-500">{row.label}</span>
                  <span className="font-bold text-[#1D5A6C]">{row.value}</span>
                </div>
              ))}
            </div>
          </div>
          <button
            onClick={() => onNavigateTab("leads")}
            className="mt-5 flex items-center justify-center gap-1.5 w-full rounded-xl border border-ink-200 bg-ink-50 py-2.5 text-xs font-bold text-ink-700 hover:bg-ink-100 transition cursor-pointer"
          >
            <span>View Lead Distribution Engine</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
