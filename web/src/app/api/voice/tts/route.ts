import { requireUser, HttpError } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { getPersona } from "@/content/personas";
import { VOICE_URL, voiceSettings } from "@/lib/voice";
import { one } from "@/lib/db";

export const POST = route(async (req) => {
  await requireUser();
  const b = await body<{ text?: string; personaId?: string; callId?: number }>(req);
  const pace = b.callId ? (one<{ pace: string }>("SELECT pace FROM calls WHERE id = ?", Number(b.callId))?.pace ?? "normal") : "normal";
  // Ritmo normal un poco más pausado que la voz base; "rápido" bastante más acelerado.
  const paceFactor = pace === "rapido" ? 1.18 : 0.95;
  const p = b.personaId ? getPersona(b.personaId) : undefined;
  if (!b.text?.trim()) throw new HttpError(400, "Texto vacío");
  const engine = voiceSettings().tts_engine;
  if (engine === "browser") throw new HttpError(409, "El motor de voz configurado es el del navegador");
  const r = await fetch(`${VOICE_URL}/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: b.text,
      engine,
      gender: p?.gender ?? "female",
      age: p?.age ?? 35,
      speed: Math.min(1.4, (p?.voice.speed ?? 1) * paceFactor),
      seed: p?.voice.seed ?? 0,
    }),
  }).catch(() => null);
  if (!r || !r.ok) throw new HttpError(502, "El servicio de voz no responde. ¿Está corriendo? (ver README)");
  return new Response(await r.arrayBuffer(), { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store", "X-Pace": pace } });
});
