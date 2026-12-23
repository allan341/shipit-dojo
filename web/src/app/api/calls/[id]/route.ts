import { requireUser } from "@/lib/auth";
import { intParam, route } from "@/lib/api";
import { all, one } from "@/lib/db";
import { getCallFor } from "@/lib/calls";
import { latestEvaluation } from "@/lib/evaluate";
import { getPersona } from "@/content/personas";
import { strictnessOf, FOCUS_PRESETS } from "@/content/criteria";

export const GET = route<RouteContext<"/api/calls/[id]">>(async (_req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const c = getCallFor(user, id);
  const p = getPersona(c.persona_id)!;
  const ev = latestEvaluation(id);
  const a = c.assignment_id
    ? one<{ id: number; title: string; instructions: string; focus_preset: string; strictness: number; custom_criterion: string }>(
        "SELECT id, title, instructions, focus_preset, strictness, custom_criterion FROM assignments WHERE id = ?",
        c.assignment_id,
      )
    : undefined;
  const note = a
    ? one<{ personal_note: string }>("SELECT personal_note FROM assignment_members WHERE assignment_id = ? AND user_id = ?", a.id, c.user_id)?.personal_note
    : undefined;
  const owner = one<{ name: string }>("SELECT name FROM users WHERE id = ?", c.user_id);
  const comments = all(
    "SELECT cm.id, cm.turn_index, cm.text, cm.created_at, u.name FROM comments cm JOIN users u ON u.id = cm.user_id WHERE cm.call_id = ? ORDER BY cm.created_at",
    id,
  );
  const ended = !["ready", "live"].includes(c.status);
  // Antes y durante el llamado, el hunter solo ve la ficha pública. Después, también lo escondido (para aprender).
  const showHidden = user.role === "coach" || ended;
  return Response.json({
    call: {
      id: c.id,
      user_id: c.user_id,
      owner: owner?.name,
      status: c.status,
      end_reason: c.end_reason,
      started_at: c.started_at,
      duration_sec: c.duration_sec,
      transcript: JSON.parse(c.transcript),
      metrics: c.metrics ? JSON.parse(c.metrics) : null,
      created_at: c.created_at,
      mood: showHidden ? c.mood : undefined,
    },
    persona: showHidden
      ? p
      : { id: p.id, name: p.name, role: p.role, difficulty: p.difficulty, store: p.store, brief: p.brief, gender: p.gender, age: p.age, voice: p.voice, patienceSeconds: p.patienceSeconds },
    assignment: a
      ? { ...a, focus_name: FOCUS_PRESETS.find((f) => f.id === a.focus_preset)?.name, strictness_name: strictnessOf(a.strictness).name, personal_note: note ?? "" }
      : null,
    evaluation: ev ? { ...ev, result: JSON.parse(ev.result), rubric: JSON.parse(ev.rubric) } : null,
    comments,
  });
});
