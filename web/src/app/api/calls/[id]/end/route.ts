import { requireUser, HttpError } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { getCallFor } from "@/lib/calls";
import { finishCall } from "@/lib/finish";
import { run } from "@/lib/db";
import type { Turn } from "@/lib/types";

export const POST = route<RouteContext<"/api/calls/[id]/end">>(async (req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const c = getCallFor(user, id);
  if (c.user_id !== user.id) throw new HttpError(403, "No es tu llamado");
  const b = await body<{ reason?: string }>(req);
  if (c.status === "ready") {
    run("DELETE FROM calls WHERE id = ?", id);
    return Response.json({ ok: true, deleted: true });
  }
  if (c.status !== "live") return Response.json({ ok: true, already: true, status: c.status });
  const turns = JSON.parse(c.transcript) as Turn[];
  const reason = b.reason === "abandoned" ? "abandoned" : "hunter_hangup";
  if (reason === "hunter_hangup") turns.push({ i: turns.length, role: "event", text: "el hunter cortó el llamado", t: (Date.now() - (c.started_at ?? Date.now())) / 1000 });
  const r = finishCall(id, c.started_at, reason, turns);
  return Response.json({ ok: true, ...r });
});
