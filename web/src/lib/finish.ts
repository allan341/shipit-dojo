import "server-only";
import { run } from "./db";
import { evaluateCall } from "./evaluate";
import { mergeFixes } from "./calls";
import type { Turn } from "./types";

/** Cierra el llamado y lanza la evaluación en segundo plano. */
export function finishCall(callId: number, startedAt: number | null, reason: "hunter_hangup" | "prospect_hangup" | "abandoned", turns: Turn[]) {
  mergeFixes(callId, turns);
  const now = Date.now();
  const lastT = turns.reduce((m, t) => Math.max(m, (t.t ?? 0) + (t.dur ?? 0)), 0);
  const duration = Math.max(startedAt ? (now - startedAt) / 1000 : 0, lastT);
  const hunterTurns = turns.filter((t) => t.role === "hunter" && t.text.trim()).length;
  const evaluate = reason !== "abandoned" && hunterTurns >= 1;
  run(
    "UPDATE calls SET status = ?, end_reason = ?, ended_at = ?, duration_sec = ?, transcript = ? WHERE id = ?",
    evaluate ? "evaluating" : "ended",
    reason,
    now,
    duration,
    JSON.stringify(turns),
    callId,
  );
  if (evaluate) {
    // No se espera: el cliente consulta el estado hasta que la evaluación esté lista.
    evaluateCall(callId).catch(() => {});
  }
  return { evaluate, duration };
}
