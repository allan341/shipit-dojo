import "server-only";
import { z } from "zod";
import { CRITERIA_BY_ID } from "@/content/criteria";
import { getPersona } from "@/content/personas";
import { all, one, run } from "./db";
import { demoEvaluation } from "./demo";
import { llmMode, MODEL, runEvaluator } from "./llm";
import { computeMetrics } from "./metrics";
import { evaluatorSystemPrompt, evaluatorUserPrompt } from "./prompts";
import type { CallMetrics, EvaluationResult, RubricItem, Turn } from "./types";

const OUTCOMES = [
  "reunion_agendada",
  "reunion_tentativa",
  "seguimiento_acordado",
  "contacto_decisor",
  "descalificado_correcto",
  "sin_resultado",
  "prospecto_colgo",
] as const;

// El orden de las propiedades importa: el modelo genera en este orden
// (primero fallas, después aciertos, recién después puntajes).
export const EvalSchema = z.object({
  fallas: z
    .array(
      z.object({
        momento: z.string().describe('"m:ss", o un rango "m:ss–m:ss" si es una omisión'),
        cita: z.string().describe('Cita literal del hunter, o "OMISIÓN" si es algo que no hizo'),
        problema: z.string(),
        gravedad: z.enum(["leve", "media", "grave"]),
      }),
    )
    .describe("Todas las fallas relevantes, en orden de aparición"),
  aciertos: z.array(z.object({ momento: z.string(), cita: z.string(), por_que: z.string() })).describe("Solo aciertos reales; puede ir vacía"),
  criterios: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      evidencia: z.string().describe('Cita literal de la transcripción, o "SIN EVIDENCIA"'),
      justificacion: z.string(),
      que_decir_en_vez: z.string().describe("Frase concreta que el hunter podría decir tal cual"),
      puntaje: z.number().int().describe("Entero de 0 a 10"),
    }),
  ),
  foco_personal: z.object({ aplica: z.boolean(), cumplido: z.boolean(), puntaje: z.number().int().describe("Entero de 0 a 10"), comentario: z.string() }),
  resultado_llamado: z.enum(OUTCOMES),
  datos_obtenidos: z.object({
    decisor: z.string(),
    courier_actual: z.string(),
    volumen: z.string(),
    same_day_o_local: z.string(),
    motivo_no: z.string(),
    proximo_paso: z.string(),
  }),
  momento_clave: z.object({ momento: z.string(), que_paso: z.string(), alternativa: z.string() }),
  ejercicio_siguiente: z.string(),
  resumen: z.string(),
});

export const EVAL_JSON_SCHEMA = (() => {
  const s = z.toJSONSchema(EvalSchema, { target: "draft-2020-12" }) as Record<string, unknown>;
  delete s.$schema;
  // La salida estructurada de la API no acepta límites numéricos ni de largo (zod los agrega en .int()).
  // Se quitan del esquema que se envía; los rangos se validan y acotan en código (scoreFrom).
  const UNSUPPORTED = ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minLength", "maxLength", "minItems", "maxItems"];
  const strip = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(strip);
    if (node && typeof node === "object") {
      const o = node as Record<string, unknown>;
      for (const k of UNSUPPORTED) delete o[k];
      Object.values(o).forEach(strip);
    }
  };
  strip(s);
  return s;
})();

/** Tope por falta de evidencia, según exigencia (se aplica en código, no depende del modelo). */
const NO_EVIDENCE_CAP: Record<number, number> = { 1: 10, 2: 10, 3: 3, 4: 2, 5: 0 };

export function buildRubric(weights: Record<string, number>, customCriterion: string): RubricItem[] {
  const items: RubricItem[] = [];
  for (const [id, w] of Object.entries(weights)) {
    if (!w || w <= 0) continue;
    if (id === "custom") continue;
    const c = CRITERIA_BY_ID[id];
    if (!c) continue;
    items.push({ id, name: c.name, description: c.description, anchors: c.anchors as unknown as Record<string, string>, weight: w });
  }
  if (customCriterion.trim()) {
    items.push({
      id: "custom",
      name: "Criterio de la semana",
      description: customCriterion.trim(),
      weight: weights.custom && weights.custom > 0 ? weights.custom : 2,
    });
  }
  return items;
}

const norm = (x: string) =>
  x
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** ¿La cita aparece (aproximadamente) en la transcripción? Evita que el evaluador invente frases. */
function quoteFound(quote: string, transcriptNorm: string) {
  const q = norm(quote.replace(/[«»"“”]/g, ""));
  if (!q || q.length < 6) return true;
  const parts = quote.split(/\.\.\.|…/).map(norm).filter((x) => x.length >= 6);
  return (parts.length ? parts : [q]).every((part) => transcriptNorm.includes(part.slice(0, 40)));
}

export function scoreFrom(result: EvaluationResult, rubric: RubricItem[], strictness: number, turns?: Turn[]): { score: number; result: EvaluationResult } {
  const cap = NO_EVIDENCE_CAP[strictness] ?? 10;
  const tnorm = turns ? norm(turns.map((t) => t.text).join(" ")) : "";
  let total = 0;
  let wsum = 0;
  const fixed = result.criterios.map((c) => {
    let p = Math.max(0, Math.min(10, Math.round(c.puntaje)));
    let evidencia = c.evidencia;
    if (/^\s*sin evidencia/i.test(evidencia)) p = Math.min(p, cap);
    else if (turns && !quoteFound(evidencia, tnorm)) evidencia = `(cita no textual) ${evidencia}`;
    return { ...c, evidencia, puntaje: p };
  });
  if (turns) {
    result = {
      ...result,
      fallas: result.fallas.map((f) => (f.cita && f.cita !== "OMISIÓN" && !quoteFound(f.cita, tnorm) ? { ...f, cita: `(aprox.) ${f.cita}` } : f)),
      foco_personal: { ...result.foco_personal, puntaje: Math.max(0, Math.min(10, Math.round(result.foco_personal.puntaje))) },
    };
  }
  for (const r of rubric) {
    const c = fixed.find((x) => x.id === r.id);
    const p = c ? c.puntaje : 0;
    total += p * r.weight;
    wsum += r.weight;
  }
  const score = wsum > 0 ? Math.round((total / wsum) * 10) : 0;
  return { score, result: { ...result, criterios: fixed } };
}

interface CallRow {
  id: number;
  user_id: number;
  assignment_id: number | null;
  persona_id: string;
  mood: string;
  transcript: string;
  duration_sec: number | null;
  end_reason: string | null;
}

interface AssignmentRow {
  id: number;
  weights: string;
  custom_criterion: string;
  strictness: number;
  min_score: number;
  instructions: string;
}

const PRACTICE_DEFAULT = { weights: "general", strictness: 3, min_score: 70 };

export async function evaluateCall(callId: number): Promise<void> {
  // Si algún turno todavía tiene solo el texto rápido de Chrome, se espera (máx. 12 s) a que llegue el de Whisper.
  for (let waited = 0; waited < 12000; waited += 500) {
    const row = one<{ transcript: string }>("SELECT transcript FROM calls WHERE id = ?", callId);
    const pending = row ? (JSON.parse(row.transcript || "[]") as Turn[]).some((t) => t.pending) : false;
    if (!pending) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  const call = one<CallRow>("SELECT * FROM calls WHERE id = ?", callId);
  if (!call) throw new Error("Llamado no existe");
  const persona = getPersona(call.persona_id);
  if (!persona) throw new Error("Personaje no existe");
  const turns = JSON.parse(call.transcript) as Turn[];
  const metrics: CallMetrics = computeMetrics(turns, call.duration_sec ?? 0, call.end_reason);
  run("UPDATE calls SET status = 'evaluating', metrics = ? WHERE id = ?", JSON.stringify(metrics), callId);

  const a = call.assignment_id ? one<AssignmentRow>("SELECT * FROM assignments WHERE id = ?", call.assignment_id) : undefined;
  const { FOCUS_PRESETS } = await import("@/content/criteria");
  const weights: Record<string, number> = a ? JSON.parse(a.weights) : FOCUS_PRESETS.find((f) => f.id === PRACTICE_DEFAULT.weights)!.weights;
  const strictness = a?.strictness ?? PRACTICE_DEFAULT.strictness;
  const minScore = a?.min_score ?? PRACTICE_DEFAULT.min_score;
  const rubric = buildRubric(weights, a?.custom_criterion ?? "");
  const personalNote = a
    ? one<{ personal_note: string }>("SELECT personal_note FROM assignment_members WHERE assignment_id = ? AND user_id = ?", a.id, call.user_id)
        ?.personal_note ?? ""
    : "";

  try {
    let raw: unknown;
    let model = MODEL;
    if (llmMode() === "demo") {
      raw = demoEvaluation(turns, rubric, metrics, persona, personalNote);
      model = "demo";
    } else {
      const sys = evaluatorSystemPrompt();
      const user = evaluatorUserPrompt({
        persona,
        mood: call.mood,
        turns,
        metrics,
        rubric,
        strictness,
        personalNote,
        instructions: a?.instructions ?? "",
      });
      const r = await runEvaluator(sys, user, EVAL_JSON_SCHEMA);
      raw = r.json;
      model = r.model;
    }
    const parsed = EvalSchema.parse(raw) as EvaluationResult;
    const { score, result } = scoreFrom(parsed, rubric, strictness, turns);
    const personalOk = result.foco_personal.aplica ? (result.foco_personal.cumplido ? 1 : 0) : null;
    const passed = score >= minScore && personalOk !== 0 ? 1 : 0;
    run(
      `INSERT INTO evaluations (call_id, model, strictness, rubric, result, score, passed, outcome, personal_ok, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      callId,
      model,
      strictness,
      JSON.stringify({ rubric, minScore, personalNote }),
      JSON.stringify(result),
      score,
      passed,
      result.resultado_llamado,
      personalOk,
      Date.now(),
    );
    run("UPDATE calls SET status = 'evaluated' WHERE id = ?", callId);
  } catch (e) {
    console.error("Error evaluando llamado", callId, e);
    run("UPDATE calls SET status = 'eval_error' WHERE id = ?", callId);
    throw e;
  }
}

export function latestEvaluation(callId: number) {
  return one<{
    id: number;
    model: string;
    strictness: number;
    rubric: string;
    result: string;
    score: number;
    passed: number;
    outcome: string;
    personal_ok: number | null;
    created_at: number;
  }>("SELECT * FROM evaluations WHERE call_id = ? ORDER BY created_at DESC, id DESC LIMIT 1", callId);
}

export function evaluationsFor(callIds: number[]) {
  if (!callIds.length) return [];
  return all<{ call_id: number; score: number; passed: number; outcome: string }>(
    `SELECT e.call_id, e.score, e.passed, e.outcome FROM evaluations e
     WHERE e.id IN (SELECT MAX(id) FROM evaluations GROUP BY call_id) AND e.call_id IN (${callIds.map(() => "?").join(",")})`,
    ...callIds,
  );
}
