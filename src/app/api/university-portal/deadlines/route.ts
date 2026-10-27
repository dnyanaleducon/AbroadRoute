import { createEntry, listEntries } from "@/lib/universityPortalEntries";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => listEntries(request, "deadlines");
export const POST = (request: Request) => createEntry(request, "deadlines");
