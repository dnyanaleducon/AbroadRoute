import { deleteEntry, updateEntry } from "@/lib/universityPortalEntries";

export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Params) {
  return updateEntry(request, "deadlines", (await params).id);
}

export async function DELETE(request: Request, { params }: Params) {
  return deleteEntry(request, "deadlines", (await params).id);
}
