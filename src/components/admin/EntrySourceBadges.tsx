import { Lock } from "lucide-react";
import type { EntrySource } from "@/lib/dataSources";

/**
 * Who added and last edited a scholarship, deadline or milestone, and
 * whether an admin locked it. `portal` words it for the university.
 */
export function EntrySourceBadges({
  source,
  portal = false,
}: {
  source?: EntrySource;
  portal?: boolean;
}) {
  if (!source) return null;
  const who = (s: "admin" | "university") =>
    s === "admin" ? (portal ? "AbroadRoute" : "admin") : portal ? "you" : "university";
  const badge = "rounded-full border px-1.5 py-0.5 text-[9px] font-bold whitespace-nowrap";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {source.enteredBy && (
        <span
          className={`${badge} ${source.enteredBy === "admin" ? "border-amethyst-200 bg-amethyst-50 text-amethyst-700" : "border-sage-200 bg-sage-50 text-sage-700"}`}
        >
          Added by {who(source.enteredBy)}
        </span>
      )}
      {source.lastEditedBy && source.lastEditedBy !== source.enteredBy && (
        <span className={`${badge} border-ink-200 bg-ink-50 text-ink-600`}>
          Edited by {who(source.lastEditedBy)}
        </span>
      )}
      {source.adminLocked && (
        <span
          className={`${badge} inline-flex items-center gap-0.5 border-copper-200 bg-copper-50 text-copper-700`}
        >
          <Lock className="h-2.5 w-2.5" />
          {portal ? "Managed by AbroadRoute" : "Admin override"}
        </span>
      )}
    </span>
  );
}
