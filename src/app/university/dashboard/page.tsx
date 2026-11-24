"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export default function UniversityDashboardRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/portal/university");
  }, [router]);

  return (
    <div className="min-h-screen bg-ink-50 flex flex-col items-center justify-center p-4">
      <Loader2 className="h-8 w-8 animate-spin text-[#1D5A6C]" />
      <p className="mt-3 text-xs font-semibold text-ink-500">
        Redirecting to University Partner Portal...
      </p>
    </div>
  );
}
