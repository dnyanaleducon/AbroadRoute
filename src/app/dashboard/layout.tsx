import type { ReactNode } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";

// Every /dashboard page needs a signed-in user
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}
