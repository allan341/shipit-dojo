import "server-only";
import { MOODS, PERSONAS, getPersona, type Difficulty, type Persona } from "@/content/personas";
import { all, getSetting, one, run } from "./db";
import { HttpError, type User } from "./auth";
import type { Turn } from "./types";

export interface AssignmentRow {
  id: number;
  title: string;
  instructions: string;
  created_by: number;
  start_date: string;
  due_date: string;
  target_calls: number;
  min_score: number;
  count_rule: "all" | "passed";
  strictness: number;
  focus_preset: string;
  weights: string;
  custom_criterion: string;
  persona_ids: string;
  difficulties: string;
  archived: number;
  created_at: number;
}

export interface CallRow {
  id: number;
  user_id: number;
  assignment_id: number | null;
  persona_id: string;
  mood: string;
  /** ritmo al hablar del cliente en este llamado: "normal" o "rapido" */
  pace: string;
  status: string;
  end_reason: string | null;
  started_at: number | null;
  ended_at: number | null;
  duration_sec: number | null;
  transcript: string;
  llm_messages: string;
  metrics: string | null;
  created_at: number;
}

export function eligiblePersonas(a: AssignmentRow | undefined): Persona[] {
  if (!a) return PERSONAS;
  const ids: string[] = JSON.parse(a.persona_ids || "[]");
  const diffs: Difficulty[] = JSON.parse(a.difficulties || "[]");
  let list = PERSONAS;
  if (ids.length) list = list.filter((p) => ids.includes(p.id));
  if (diffs.length) list = list.filter((p) => diffs.includes(p.difficulty));
  return list.length ? list : PERSONAS;
}

/** Elige el personaje menos usado por este hunter dentro de la tarea (al azar entre empatados). */
function pickPersona(userId: number, a: AssignmentRow | undefined): Persona {
  const pool = eligiblePersonas(a);
  const counts = new Map<string, number>();
  const rows = all<{ persona_id: string; n: number }>(
    `SELECT persona_id, COUNT(*) AS n FROM calls WHERE user_id = ? ${a ? "AND assignment_id = ?" : ""} GROUP BY persona_id`,
    ...(a ? [userId, a.id] : [userId]),
  );
  for (const r of rows) counts.set(r.persona_id, r.n);
  const min = Math.min(...pool.map((p) => counts.get(p.id) ?? 0));
  const least = pool.filter((p) => (counts.get(p.id) ?? 0) === min);
  return least[Math.floor(Math.random() * least.length)];
}

export function createCall(user: User, opts: { assignmentId?: number | null; personaId?: string | null }) {
  let a: AssignmentRow | undefined;
  if (opts.assignmentId) {
    a = one<AssignmentRow>("SELECT * FROM assignments WHERE id = ?", opts.assignmentId);
    if (!a) throw new HttpError(404, "Tarea no encontrada");
    const member = one("SELECT 1 FROM assignment_members WHERE assignment_id = ? AND user_id = ?", a.id, user.id);
    if (!member && user.role !== "coach") throw new HttpError(403, "Esta tarea no es tuya");
  }
  let persona: Persona | undefined;
  if (opts.personaId) {
    persona = getPersona(opts.personaId);
    if (!persona) throw new HttpError(404, "Personaje no encontrado");
  } else {
    persona = pickPersona(user.id, a);
  }
  const moods = MOODS[persona.difficulty];
  let mood = moods[Math.floor(Math.random() * moods.length)];
  // Variante "habla rápido": algunos prospectos hablan acelerado y ponen nervioso al hunter.
  const fast = getSetting("fast_talkers", "sometimes");
  const pace = fast === "always" || (fast === "sometimes" && Math.random() < FAST_TALKER_ODDS) ? "rapido" : "normal";
  if (pace === "rapido") mood += " " + FAST_TALKER_MOOD;
  const { id } = run(
    "INSERT INTO calls (user_id, assignment_id, persona_id, mood, pace, status, created_at) VALUES (?, ?, ?, ?, ?, 'ready', ?)",
    user.id,
    a?.id ?? null,
    persona.id,
    mood,
    pace,
    Date.now(),
  );
  return id;
}

export function getCallFor(user: User, id: number): CallRow {
  const c = one<CallRow>("SELECT * FROM calls WHERE id = ?", id);
  if (!c) throw new HttpError(404, "Llamado no encontrado");
  if (c.user_id !== user.id && user.role !== "coach") throw new HttpError(403, "No puedes ver este llamado");
  return c;
}

/**
 * Las correcciones de Whisper llegan en paralelo a la respuesta del cliente. Antes de guardar una
 * copia de la transcripción, se conservan las correcciones que ya estén en la base (todo es síncrono,
 * así que leer-fusionar-escribir no se cruza con otra escritura).
 */
/** Probabilidad de que el cliente hable rápido cuando el ajuste está en "a veces". */
const FAST_TALKER_ODDS = 0.25;
const FAST_TALKER_MOOD =
  "Además, hoy hablas rápido y de corrido: encadenas frases casi sin pausa y, si el hunter se enreda o va lento, lo apuras («ya, ya, ¿y?»).";

export function mergeFixes(id: number, turns: Turn[]): Turn[] {
  const row = one<{ transcript: string }>("SELECT transcript FROM calls WHERE id = ?", id);
  if (!row) return turns;
  const stored = JSON.parse(row.transcript || "[]") as Turn[];
  for (const st of stored) {
    const cur = turns[st.i];
    if (st.fixed && cur && cur.role === "hunter" && !cur.fixed) turns[st.i] = { ...cur, text: st.text, fast: st.fast, audio: st.audio ?? cur.audio, dur: st.dur ?? cur.dur, fixed: true, pending: false };
  }
  return turns;
}

/** Reemplaza el texto rápido de un turno del hunter por la transcripción de Whisper. */
export function applyWhisperFix(id: number, i: number, fix: { text?: string; audio?: string; duration?: number }) {
  const row = one<{ transcript: string }>("SELECT transcript FROM calls WHERE id = ?", id);
  if (!row) return false;
  const turns = JSON.parse(row.transcript || "[]") as Turn[];
  const t = turns[i];
  if (!t || t.role !== "hunter" || t.fixed) return false;
  const text = (fix.text ?? "").trim();
  turns[i] = {
    ...t,
    text: text || t.text,
    fast: text ? t.text : undefined,
    audio: fix.audio ?? t.audio,
    dur: fix.duration && t.dur ? Math.min(t.dur, fix.duration) : t.dur,
    fixed: true,
    pending: false,
  };
  run("UPDATE calls SET transcript = ? WHERE id = ?", JSON.stringify(turns), id);
  return true;
}

export function saveTranscript(id: number, turns: Turn[], llmMessages?: unknown[]) {
  mergeFixes(id, turns);
  if (llmMessages) run("UPDATE calls SET transcript = ?, llm_messages = ? WHERE id = ?", JSON.stringify(turns), JSON.stringify(llmMessages), id);
  else run("UPDATE calls SET transcript = ? WHERE id = ?", JSON.stringify(turns), id);
}

// ─────────────── Progreso de tareas (hecho / no hecho) ───────────────

export interface Progress {
  assignmentId: number;
  userId: number;
  done: number; // llamados que cuentan
  attempted: number; // llamados evaluados en total
  target: number;
  avgScore: number | null;
  bestScore: number | null;
  personalOkRate: number | null;
  status: "hecha" | "en_curso" | "no_cumplida" | "no_iniciada";
}

export function todayISO() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function progressFor(a: AssignmentRow, userId: number): Progress {
  const rows = all<{ score: number; passed: number; personal_ok: number | null; hunter_turns: number }>(
    `SELECT e.score, e.passed, e.personal_ok,
            (SELECT COUNT(*) FROM json_each(c.transcript) j WHERE json_extract(j.value, '$.role') = 'hunter') AS hunter_turns
     FROM calls c
     JOIN evaluations e ON e.id = (SELECT MAX(id) FROM evaluations WHERE call_id = c.id)
     WHERE c.assignment_id = ? AND c.user_id = ?`,
    a.id,
    userId,
  );
  const valid = rows.filter((r) => r.hunter_turns >= 2);
  const counted = a.count_rule === "passed" ? valid.filter((r) => r.passed) : valid;
  const scores = valid.map((r) => r.score);
  const personal = valid.filter((r) => r.personal_ok != null);
  const done = counted.length;
  const overdue = todayISO() > a.due_date;
  const status: Progress["status"] = done >= a.target_calls ? "hecha" : overdue ? "no_cumplida" : done > 0 || rows.length > 0 ? "en_curso" : "no_iniciada";
  return {
    assignmentId: a.id,
    userId,
    done,
    attempted: valid.length,
    target: a.target_calls,
    avgScore: scores.length ? Math.round(scores.reduce((x, y) => x + y, 0) / scores.length) : null,
    bestScore: scores.length ? Math.max(...scores) : null,
    personalOkRate: personal.length ? personal.filter((r) => r.personal_ok).length / personal.length : null,
    status,
  };
}
