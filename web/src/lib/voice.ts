import "server-only";
import { getSetting } from "./db";

export const VOICE_URL = process.env.VOICE_URL || "http://127.0.0.1:8787";

export type TtsEngine = "kokoro" | "macos" | "omnivoice" | "browser";
export type SttEngine = "hybrid" | "whisper" | "browser";

export function voiceSettings() {
  return {
    tts_engine: getSetting("tts_engine", process.env.DOJO_TTS_ENGINE || "kokoro") as TtsEngine,
    stt_engine: getSetting("stt_engine", process.env.DOJO_STT_ENGINE || "hybrid") as SttEngine,
    fast_talkers: getSetting("fast_talkers", "sometimes") as "never" | "sometimes" | "always",
    silence_ms: Number(getSetting("silence_ms", "900")),
    hands_free: getSetting("hands_free", "1") === "1",
    backchannel: getSetting("backchannel", "1") === "1",
  };
}

export async function voiceHealth(): Promise<{ ok: boolean; [k: string]: unknown }> {
  try {
    const r = await fetch(`${VOICE_URL}/health`, { signal: AbortSignal.timeout(2500) });
    return (await r.json()) as { ok: boolean };
  } catch {
    return { ok: false };
  }
}
