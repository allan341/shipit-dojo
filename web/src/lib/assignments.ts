import "server-only";
import { FOCUS_PRESETS } from "@/content/criteria";
import { PERSONAS } from "@/content/personas";
import { HttpError } from "./auth";
import { all, one, run } from "./db";
import { progressFor, type AssignmentRow } from "./calls";

export interface AssignmentInput {
  title?: string;
  instructions?: string;
  start_date?: string;
  due_date?: string;
  target_calls?: number;
  min_score?: number;
  count_rule?: "all" | "passed";
  strictness?: number;
  focus_preset?: string;
  weights?: Record<string, number>;
  custom_criterion?: string;
  persona_ids?: string[];
  difficulties?: string[];
  members?: { user_id: number; personal_note?: string }[];
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateAssignment(b: AssignmentInput, partial = false) {
  const out: Record<string, string | number> = {};
  if (!partial || b.title !== undefined) {
    if (!b.title?.trim()) throw new HttpError(400, "Ponle un título a la tarea");
    out.title = b.title.trim();
  }
  if (b.instructions !== undefined) out.instructions = String(b.instructions);
  for (const k of ["start_date", "due_date"] as const) {
    if (!partial || b[k] !== undefined) {
      if (!b[k] || !DATE.test(b[k]!)) throw new HttpError(400, "Fechas inválidas");
      out[k] = b[k]!;
    }
  }
  if (out.start_date && out.due_date && out.start_date > out.due_date) throw new HttpError(400, "La fecha de término es anterior al inicio");
  if (b.target_calls !== undefined) out.target_calls = Math.max(1, Math.min(200, Math.round(Number(b.target_calls))));
  if (b.min_score !== undefined) out.min_score = Math.max(0, Math.min(100, Math.round(Number(b.min_score))));
  if (b.count_rule !== undefined) out.count_rule = b.count_rule === "passed" ? "passed" : "all";
  if (b.strictness !== undefined) out.strictness = Math.max(1, Math.min(5, Math.round(Number(b.strictness))));
  if (b.focus_preset !== undefined) out.focus_preset = String(b.focus_preset);
  if (b.weights !== undefined || (!partial && b.focus_preset)) {
    const w = b.weights ?? FOCUS_PRESETS.find((f) => f.id === b.focus_preset)?.weights ?? FOCUS_PRESETS[0].weights;
    const clean: Record<string, number> = {};
    for (const [k, v] of Object.entries(w)) if (Number(v) > 0) clean[k] = Math.min(5, Number(v));
    if (!Object.keys(clean).length && !b.custom_criterion?.trim()) throw new HttpError(400, "Elige al menos un criterio");
    out.weights = JSON.stringify(clean);
  }
  if (b.custom_criterion !== undefined) out.custom_criterion = String(b.custom_criterion);
  if (b.persona_ids !== undefined) out.persona_ids = JSON.stringify(b.persona_ids.filter((id) => PERSONAS.some((p) => p.id === id)));
  if (b.difficulties !== undefined) out.difficulties = JSON.stringify(b.difficulties.filter((d) => ["facil", "medio", "dificil"].includes(d)));
  return out;
}

export function setMembers(assignmentId: number, members: { user_id: number; personal_note?: string }[]) {
  run("DELETE FROM assignment_members WHERE assignment_id = ?", assignmentId);
  for (const m of members) {
    if (!one("SELECT 1 FROM users WHERE id = ?", m.user_id)) continue;
    run("INSERT INTO assignment_members (assignment_id, user_id, personal_note) VALUES (?, ?, ?)", assignmentId, m.user_id, (m.personal_note ?? "").trim());
  }
}

export function assignmentView(a: AssignmentRow) {
  const members = all<{ user_id: number; personal_note: string; name: string; email: string }>(
    `SELECT m.user_id, m.personal_note, u.name, u.email FROM assignment_members m JOIN users u ON u.id = m.user_id
     WHERE m.assignment_id = ? ORDER BY u.name`,
    a.id,
  );
  return {
    ...a,
    weights: JSON.parse(a.weights),
    persona_ids: JSON.parse(a.persona_ids),
    difficulties: JSON.parse(a.difficulties),
    members: members.map((m) => ({ ...m, progress: progressFor(a, m.user_id) })),
  };
}
