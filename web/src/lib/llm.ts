import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { BetaContentBlock, BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { getSetting } from "./db";

// Modelo y esfuerzo: por defecto Opus 5.5 con esfuerzo alto, igual que usar Claude directo.
export const MODEL = process.env.DOJO_MODEL || "claude-opus-5-5";
type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export function personaEffort(): Effort {
  return (getSetting("persona_effort", process.env.DOJO_PERSONA_EFFORT || "high") as Effort) || "high";
}
export function evaluatorEffort(): Effort {
  return (getSetting("evaluator_effort", process.env.DOJO_EVALUATOR_EFFORT || "high") as Effort) || "high";
}

/** Sin API key la app funciona en "modo demo": respuestas simuladas, para explorar la herramienta. */
export function llmMode(): "anthropic" | "demo" {
  if (process.env.DOJO_FORCE_DEMO === "1") return "demo";
  return process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? "anthropic" : "demo";
}

let _client: Anthropic | null = null;
function client() {
  if (!_client) _client = new Anthropic({ maxRetries: 2 });
  return _client;
}

const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export type PersonaEvent = { type: "delta"; text: string } | { type: "final"; text: string; content: BetaContentBlock[] | null; refused?: boolean };

/**
 * Respuesta del personaje en streaming. Devuelve los fragmentos de texto a medida que llegan y,
 * al final, el contenido completo (incluye bloques de razonamiento, que se guardan tal cual para el
 * siguiente turno).
 */
export async function* streamPersonaReply(system: string, messages: BetaMessageParam[], label = ""): AsyncGenerator<PersonaEvent> {
  const t0 = Date.now();
  let firstText = 0;
  const stream = client().beta.messages.stream({
    model: MODEL,
    max_tokens: 16000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: personaEffort() },
    cache_control: { type: "ephemeral" },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      if (!firstText) firstText = Date.now();
      yield { type: "delta", text: event.delta.text };
    }
  }
  const final = await stream.finalMessage();
  const u = final.usage;
  console.log(
    `[latencia] ${label} esfuerzo=${personaEffort()} primer texto ${((firstText || Date.now()) - t0) / 1000}s · total ${(Date.now() - t0) / 1000}s · ` +
      `cache leído ${u.cache_read_input_tokens ?? 0} / escrito ${u.cache_creation_input_tokens ?? 0} / sin cache ${u.input_tokens} · salida ${u.output_tokens}`,
  );
  const text = final.content
    .filter((b): b is Extract<BetaContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
  yield { type: "final", text, content: final.content, refused: final.stop_reason === "refusal" };
}

/**
 * Precalienta el cache del prompt del personaje mientras suena el teléfono, para que la primera
 * respuesta real no pague la lectura completa del prompt. max_tokens 0: no genera texto ni cobra salida.
 * Debe usar el mismo modelo, razonamiento y esfuerzo que streamPersonaReply para que el cache sirva.
 */
export async function prewarmPersona(system: string, firstUserMessage: string): Promise<void> {
  try {
    await client().beta.messages.create({
      model: MODEL,
      max_tokens: 0,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: personaEffort() },
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: firstUserMessage }],
    });
  } catch (e) {
    console.warn("[latencia] no se pudo precalentar el cache:", e instanceof Error ? e.message : e);
  }
}

/** Llamado al evaluador con salida estructurada (JSON Schema). */
export async function runEvaluator(system: string, user: string, schema: Record<string, unknown>): Promise<{ json: unknown; model: string }> {
  const stream = client().beta.messages.stream({
    model: MODEL,
    max_tokens: 32000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: evaluatorEffort(), format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content: user }],
  });
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new Error("El evaluador rechazó la solicitud.");
  if (final.stop_reason === ("schema_enforcement_failed" as typeof final.stop_reason)) throw new Error("La evaluación no respetó el formato; reintenta.");
  if (final.stop_reason === "max_tokens") throw new Error("La evaluación quedó incompleta (límite de tokens).");
  const text = final.content
    .filter((b): b is Extract<BetaContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
  return { json: JSON.parse(text), model: final.model };
}

/** Respuesta corta a una pregunta sobre el registro de cambios (sin streaming: es breve). */
export async function askAboutChanges(system: string, question: string): Promise<string> {
  const final = await client().beta.messages.create({
    model: MODEL,
    max_tokens: 2000,
    betas: [FALLBACK_BETA],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "low" },
    system,
    messages: [{ role: "user", content: question }],
  });
  if (final.stop_reason === "refusal") return "No pude responder esa pregunta.";
  return final.content
    .filter((b): b is Extract<BetaContentBlock, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}
