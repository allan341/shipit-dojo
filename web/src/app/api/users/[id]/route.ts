import { requireCoach } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { run } from "@/lib/db";

export const PATCH = route<RouteContext<"/api/users/[id]">>(async (req, ctx) => {
  const me = await requireCoach();
  const id = intParam((await ctx.params).id);
  const b = await body<{ resetPin?: boolean; active?: boolean; name?: string; role?: string }>(req);
  if (b.resetPin) {
    run("UPDATE users SET pin_hash = NULL, pin_salt = NULL, failed_attempts = 0, locked_until = NULL WHERE id = ?", id);
    run("DELETE FROM sessions WHERE user_id = ?", id);
  }
  if (typeof b.active === "boolean") {
    if (id === me.id && !b.active) return Response.json({ error: "No puedes desactivarte a ti misma/o" }, { status: 400 });
    run("UPDATE users SET active = ? WHERE id = ?", b.active ? 1 : 0, id);
    if (!b.active) run("DELETE FROM sessions WHERE user_id = ?", id);
  }
  if (b.name?.trim()) run("UPDATE users SET name = ? WHERE id = ?", b.name.trim(), id);
  if (b.role === "coach" || b.role === "hunter") {
    if (id === me.id && b.role !== "coach") return Response.json({ error: "No puedes quitarte el rol de coach" }, { status: 400 });
    run("UPDATE users SET role = ? WHERE id = ?", b.role, id);
  }
  return Response.json({ ok: true });
});
