import { requireCoach, requireUser } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { setSetting } from "@/lib/db";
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
};

export const PATCH = route(async (req) => {
  await requireCoach();
  const b = await body<Record<string, unknown>>(req);
  for (const [k, v] of Object.entries(b)) {
    const rule = ALLOWED[k];
    if (!rule) continue;
    if (rule === "number") {
      const n = Math.round(Number(v));
      if (n >= 500 && n <= 4000) setSetting(k, String(n));
    } else if (rule === "bool") setSetting(k, v ? "1" : "0");
    else if (rule.includes(String(v))) setSetting(k, String(v));
  }
  return Response.json({ ok: true });
});
