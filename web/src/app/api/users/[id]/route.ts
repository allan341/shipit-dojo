import { requireCoach } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { logChange, one, run } from "@/lib/db";

export const PATCH = route<RouteContext<"/api/users/[id]">>(async (req, ctx) => {
  const me = await requireCoach();
  const id = intParam((await ctx.params).id);
  const b = await body<{ resetPin?: boolean; active?: boolean; name?: string; role?: string }>(req);
  const who = one<{ name: string }>("SELECT name FROM users WHERE id = ?", id)?.name ?? `usuario ${id}`;
  const log = (s: string) => logChange("usuarios", me.name, s);
  if (b.resetPin) {
    run("UPDATE users SET pin_hash = NULL, pin_salt = NULL, failed_attempts = 0, locked_until = NULL WHERE id = ?", id);
    run("DELETE FROM sessions WHERE user_id = ?", id);
    log(`Reinició el PIN de ${who}`);
  }
  if (typeof b.active === "boolean") {
    if (id === me.id && !b.active) return Response.json({ error: "No puedes desactivarte a ti misma/o" }, { status: 400 });
    run("UPDATE users SET active = ? WHERE id = ?", b.active ? 1 : 0, id);
    if (!b.active) run("DELETE FROM sessions WHERE user_id = ?", id);
    log(`${b.active ? "Reactivó" : "Desactivó"} a ${who}`);
  }
  if (b.name?.trim() && b.name.trim() !== who) {
    run("UPDATE users SET name = ? WHERE id = ?", b.name.trim(), id);
    log(`Cambió el nombre de ${who} a ${b.name.trim()}`);
  }
  if (b.role === "coach" || b.role === "hunter") {
    if (id === me.id && b.role !== "coach") return Response.json({ error: "No puedes quitarte el rol de coach" }, { status: 400 });
    run("UPDATE users SET role = ? WHERE id = ?", b.role, id);
    log(`Cambió el rol de ${who} a ${b.role}`);
  }
  return Response.json({ ok: true });
});
