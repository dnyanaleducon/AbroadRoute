"use client";

import { useEffect } from "react";

/** Counts a view of this university's page for its portal analytics. */
export function UniversityViewTracker({ universityId }: { universityId: string }) {
  useEffect(() => {
    // Once per university per browser tab session
    const key = `viewed-university:${universityId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked: the server still limits repeat counts
    }
    fetch("/api/universities/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ universityId }),
      keepalive: true,
    }).catch(() => {});
  }, [universityId]);

  return null;
}
