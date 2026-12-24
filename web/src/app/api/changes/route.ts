import { requireCoach } from "@/lib/auth";
import { route } from "@/lib/api";
import { listChanges } from "@/lib/changes";

export const GET = route(async () => {
  await requireCoach();
  return Response.json({ changes: listChanges() });
});
