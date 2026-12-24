import { requireCoach, requireUser, HttpError } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { all, one, run, logChange } from "@/lib/db";
import type { AssignmentRow } from "@/lib/calls";
import { evaluationsFor } from "@/lib/evaluate";
import { assignmentView, setMembers, validateAssignment, type AssignmentInput } from "@/lib/assignments";
import { getPersona } from "@/content/personas";

type Ctx = RouteContext<"/api/assignments/[id]">;

export const GET = route<Ctx>(async (_req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const a = one<AssignmentRow>("SELECT * FROM assignments WHERE id = ?", id);
  if (!a) throw new HttpError(404, "Tarea no encontrada");
  if (user.role !== "coach" && !one("SELECT 1 FROM assignment_members WHERE assignment_id = ? AND user_id = ?", id, user.id))
    throw new HttpError(403, "No es tu tarea");
  const calls = all<{ id: number; user_id: number; persona_id: string; status: string; duration_sec: number | null; created_at: number; name: string }>(
    `SELECT c.id, c.user_id, c.persona_id, c.status, c.duration_sec, c.created_at, u.name FROM calls c JOIN users u ON u.id = c.user_id
     WHERE c.assignment_id = ? ${user.role === "coach" ? "" : "AND c.user_id = " + user.id} ORDER BY c.created_at DESC`,
    id,
  );
  const evals = new Map(evaluationsFor(calls.map((c) => c.id)).map((e) => [e.call_id, e]));
  return Response.json({
    assignment: assignmentView(a),
    calls: calls.map((c) => { const p = getPersona(c.persona_id); return { ...c, persona_name: p?.name, store_name: p?.store.name, difficulty: p?.difficulty, evaluation: evals.get(c.id) ?? null }; }),
  });
});

export const PATCH = route<Ctx>(async (req, ctx) => {
  const me = await requireCoach();
  const id = intParam((await ctx.params).id);
  const before = one<Record<string, unknown>>("SELECT * FROM assignments WHERE id = ?", id);
  if (!before) throw new HttpError(404, "Tarea no encontrada");
  const b = await body<AssignmentInput & { archived?: boolean }>(req);
  const v = validateAssignment(b, true);
  const keys = Object.keys(v);
  if (keys.length) run(`UPDATE assignments SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`, ...keys.map((k) => v[k]), id);
  if (typeof b.archived === "boolean") run("UPDATE assignments SET archived = ? WHERE id = ?", b.archived ? 1 : 0, id);
  if (b.members) setMembers(id, b.members);
  const FIELD: Record<string, string> = {
    title: "título", instructions: "instrucciones", start_date: "inicio", due_date: "plazo", target_calls: "meta de llamados",
    min_score: "nota mínima", count_rule: "qué llamados cuentan", strictness: "exigencia", focus_preset: "foco",
    weights: "pesos de los criterios", custom_criterion: "criterio extra", persona_ids: "clientes", difficulties: "dificultades",
  };
  const changed = keys.filter((k) => String(before[k] ?? "") !== String(v[k] ?? ""));
  const parts = changed.map((k) =>
    ["title", "due_date", "start_date", "target_calls", "min_score", "strictness"].includes(k) ? `${FIELD[k] ?? k}: ${before[k]} → ${v[k]}` : FIELD[k] ?? k,
  );
  if (b.members) parts.push("participantes o focos personales");
  if (typeof b.archived === "boolean" && Number(before.archived) !== (b.archived ? 1 : 0)) parts.push(b.archived ? "archivada" : "desarchivada");
  if (parts.length) logChange("tareas", me.name, `Editó la tarea «${String(v.title ?? before.title)}»`, parts.join("; "));
  return Response.json({ ok: true });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const me = await requireCoach();
  const id = intParam((await ctx.params).id);
  run("UPDATE assignments SET archived = 1 WHERE id = ?", id);
  const t = one<{ title: string }>("SELECT title FROM assignments WHERE id = ?", id);
  if (t) logChange("tareas", me.name, `Archivó la tarea «${t.title}»`);
  return Response.json({ ok: true });
});
