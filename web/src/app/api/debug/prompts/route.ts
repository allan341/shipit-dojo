import { requireCoach, HttpError } from "@/lib/auth";
import { route } from "@/lib/api";
import { one } from "@/lib/db";
import { getPersona, MOODS } from "@/content/personas";
import { FOCUS_PRESETS } from "@/content/criteria";
import { personaSystemPrompt, evaluatorSystemPrompt, evaluatorUserPrompt } from "@/lib/prompts";
import { buildRubric, EVAL_JSON_SCHEMA } from "@/lib/evaluate";
import { computeMetrics } from "@/lib/metrics";
import type { CallRow, AssignmentRow } from "@/lib/calls";
import type { Turn } from "@/lib/types";

// Solo en desarrollo: muestra los prompts exactos que recibe Claude (para revisar y afinar).
export const GET = route(async (req) => {
  if (process.env.NODE_ENV === "production") throw new HttpError(404, "No disponible");
  await requireCoach();
  const url = new URL(req.url);
  const personaId = url.searchParams.get("persona");
  const callId = url.searchParams.get("callId");
  if (personaId) {
    const p = getPersona(personaId);
    if (!p) throw new HttpError(404, "No existe");
    const mood = url.searchParams.get("mood") ?? MOODS[p.difficulty][0];
    return Response.json({ system: personaSystemPrompt(p, mood), opening: p.openingLine });
  }
  if (callId) {
    const call = one<CallRow>("SELECT * FROM calls WHERE id = ?", Number(callId));
    if (!call) throw new HttpError(404, "No existe");
    const persona = getPersona(call.persona_id)!;
    const turns = JSON.parse(call.transcript) as Turn[];
    const a = call.assignment_id ? one<AssignmentRow>("SELECT * FROM assignments WHERE id = ?", call.assignment_id) : undefined;
    const weights = a ? JSON.parse(a.weights) : FOCUS_PRESETS[0].weights;
    const rubric = buildRubric(weights, a?.custom_criterion ?? "");
    const personalNote = a ? one<{ personal_note: string }>("SELECT personal_note FROM assignment_members WHERE assignment_id = ? AND user_id = ?", a.id, call.user_id)?.personal_note ?? "" : "";
    return Response.json({
      system: evaluatorSystemPrompt(),
      user: evaluatorUserPrompt({ persona, mood: call.mood, turns, metrics: computeMetrics(turns, call.duration_sec ?? 0, call.end_reason), rubric, strictness: a?.strictness ?? 3, personalNote, instructions: a?.instructions ?? "" }),
      schema: EVAL_JSON_SCHEMA,
    });
  }
  throw new HttpError(400, "Pasa ?persona= o ?callId=");
});
