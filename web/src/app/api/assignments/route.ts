import { requireUser, HttpError } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { all, run, logChange } from "@/lib/db";
import { progressFor, type AssignmentRow } from "@/lib/calls";
import { assignmentView, setMembers, validateAssignment, type AssignmentInput } from "@/lib/assignments";

export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const archived = url.searchParams.get("archived") === "1" ? 1 : 0;
  if (user.role === "coach" && url.searchParams.get("mine") !== "1") {
    const rows = all<AssignmentRow>("SELECT * FROM assignments WHERE archived = ? ORDER BY due_date DESC, id DESC", archived);
    return Response.json({ assignments: rows.map(assignmentView) });
  }
  const rows = all<AssignmentRow & { personal_note: string }>(
    `SELECT a.*, m.personal_note FROM assignments a JOIN assignment_members m ON m.assignment_id = a.id
     WHERE m.user_id = ? AND a.archived = 0 ORDER BY a.due_date ASC`,
    user.id,
  );
  return Response.json({
    assignments: rows.map((a) => ({
      id: a.id,
      title: a.title,
      instructions: a.instructions,
      start_date: a.start_date,
      due_date: a.due_date,
      target_calls: a.target_calls,
      min_score: a.min_score,
      count_rule: a.count_rule,
      strictness: a.strictness,
      focus_preset: a.focus_preset,
      weights: JSON.parse(a.weights),
      custom_criterion: a.custom_criterion,
      difficulties: JSON.parse(a.difficulties),
      personal_note: a.personal_note,
      progress: progressFor(a, user.id),
    })),
  });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  if (user.role !== "coach") throw new HttpError(403, "Solo coaches");
  const b = await body<AssignmentInput>(req);
  const v = validateAssignment(b);
  const { id } = run(
    `INSERT INTO assignments (title, instructions, created_by, start_date, due_date, target_calls, min_score, count_rule, strictness,
      focus_preset, weights, custom_criterion, persona_ids, difficulties, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    v.title,
    v.instructions ?? "",
    user.id,
    v.start_date,
    v.due_date,
    v.target_calls ?? 10,
    v.min_score ?? 70,
    v.count_rule ?? "all",
    v.strictness ?? 3,
    v.focus_preset ?? "general",
    v.weights,
    v.custom_criterion ?? "",
    v.persona_ids ?? "[]",
    v.difficulties ?? '["facil","medio","dificil"]',
    Date.now(),
  );
  setMembers(id, b.members ?? []);
  logChange("tareas", user.name, `Creó la tarea «${v.title}»`, `Plazo ${v.due_date}, meta ${v.target_calls ?? 10} llamados, exigencia ${v.strictness ?? 3} de 5, nota mínima ${v.min_score ?? 70}.`);
  return Response.json({ ok: true, id });
});
