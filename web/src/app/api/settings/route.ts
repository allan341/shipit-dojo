import { requireCoach, requireUser } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { getSetting, logChange, setSetting } from "@/lib/db";
import { evaluatorEffort, llmMode, MODEL, personaEffort } from "@/lib/llm";
import { voiceHealth, voiceSettings } from "@/lib/voice";

export const GET = route(async () => {
  await requireUser();
  return Response.json({
    mode: llmMode(),
    model: MODEL,
    persona_effort: personaEffort(),
    evaluator_effort: evaluatorEffort(),
    voice: voiceSettings(),
    voice_service: await voiceHealth(),
  });
});

const ALLOWED: Record<string, string[] | "number" | "bool"> = {
  tts_engine: ["kokoro", "macos", "omnivoice", "browser"],
  stt_engine: ["hybrid", "whisper", "browser"],
  persona_effort: ["low", "medium", "high", "xhigh", "max"],
  evaluator_effort: ["low", "medium", "high", "xhigh", "max"],
  fast_talkers: ["never", "sometimes", "always"],
  silence_ms: "number",
  hands_free: "bool",
  backchannel: "bool",
};

// Nombres simples para el registro de cambios.
const LABEL: Record<string, string> = {
  tts_engine: "Voz del cliente",
  stt_engine: "Reconocimiento de voz",
  persona_effort: "Esfuerzo del cliente simulado",
  evaluator_effort: "Esfuerzo del evaluador",
  fast_talkers: "Clientes que hablan rápido",
  silence_ms: "Silencio para cerrar el turno",
  hands_free: "Modo por defecto",
  backchannel: "Reacciones del cliente mientras habla el hunter",
};
const VALUE: Record<string, string> = {
  kokoro: "Kokoro", macos: "voces de macOS", omnivoice: "OmniVoice", browser: "navegador",
  hybrid: "Rápido", whisper: "solo Whisper",
  low: "bajo", medium: "medio", high: "alto", xhigh: "muy alto", max: "máximo",
  never: "nunca", sometimes: "a veces", always: "siempre",
};
// Valor que rige cuando nunca se ha guardado el ajuste (para mostrar "antes → después").
const DEFAULTS: Record<string, string> = {
  tts_engine: process.env.DOJO_TTS_ENGINE || "kokoro",
  stt_engine: process.env.DOJO_STT_ENGINE || "hybrid",
  persona_effort: process.env.DOJO_PERSONA_EFFORT || "high",
  evaluator_effort: process.env.DOJO_EVALUATOR_EFFORT || "high",
  fast_talkers: "sometimes",
  silence_ms: "900",
  hands_free: "1",
  backchannel: "1",
};

function show(k: string, v: string) {
  if (k === "silence_ms") return `${(Number(v) / 1000).toLocaleString("es-CL")} s`;
  if (k === "hands_free") return v === "1" ? "manos libres" : "pulsar para hablar";
  if (k === "backchannel") return v === "1" ? "sí" : "no";
  return VALUE[v] ?? v;
}

export const PATCH = route(async (req) => {
  const me = await requireCoach();
  const b = await body<Record<string, unknown>>(req);
  for (const [k, v] of Object.entries(b)) {
    const rule = ALLOWED[k];
    if (!rule) continue;
    let next: string | null = null;
    if (rule === "number") {
      const n = Math.round(Number(v));
      if (n >= 500 && n <= 4000) next = String(n);
    } else if (rule === "bool") next = v ? "1" : "0";
    else if (rule.includes(String(v))) next = String(v);
    if (next === null) continue;
    const prev = getSetting(k, DEFAULTS[k] ?? "");
    setSetting(k, next);
    if (prev !== next) logChange("ajustes", me.name, `${LABEL[k] ?? k}: ${prev ? `${show(k, prev)} → ` : ""}${show(k, next)}`);
  }
  return Response.json({ ok: true });
});
