import { requireCoach, requireUser, HttpError } from "@/lib/auth";
import { intParam, route } from "@/lib/api";
import { getCallFor } from "@/lib/calls";
import { evaluateCall } from "@/lib/evaluate";

// Re-evaluar: el coach puede pedirlo siempre (por ejemplo tras cambiar la exigencia de la tarea);
// el hunter solo si la evaluación falló.
export const POST = route<RouteContext<"/api/calls/[id]/evaluate">>(async (_req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const c = getCallFor(user, id);
  if (user.role !== "coach" && c.status !== "eval_error") await requireCoach();
  if (["ready", "live"].includes(c.status)) throw new HttpError(409, "El llamado no ha terminado");
  if (c.status === "evaluating") return Response.json({ ok: true, already: true });
  evaluateCall(id).catch(() => {});
  return Response.json({ ok: true });
});
