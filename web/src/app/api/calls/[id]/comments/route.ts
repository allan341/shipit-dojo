import { requireUser } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { getCallFor } from "@/lib/calls";
import { run } from "@/lib/db";

export const POST = route<RouteContext<"/api/calls/[id]/comments">>(async (req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  getCallFor(user, id);
  const b = await body<{ text?: string; turnIndex?: number | null }>(req);
  if (!b.text?.trim()) return Response.json({ error: "Comentario vacío" }, { status: 400 });
  run(
    "INSERT INTO comments (call_id, user_id, turn_index, text, created_at) VALUES (?, ?, ?, ?, ?)",
    id,
    user.id,
    typeof b.turnIndex === "number" ? b.turnIndex : null,
    b.text.trim(),
    Date.now(),
  );
  return Response.json({ ok: true });
});
