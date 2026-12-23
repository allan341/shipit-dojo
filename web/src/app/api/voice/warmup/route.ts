import { requireUser } from "@/lib/auth";
import { route } from "@/lib/api";
import { VOICE_URL } from "@/lib/voice";

// Precarga los modelos de voz (se llama al abrir la pantalla de preparación del llamado).
export const POST = route(async () => {
  await requireUser();
  await fetch(`${VOICE_URL}/warmup`, { method: "POST", signal: AbortSignal.timeout(2000) }).catch(() => null);
  return Response.json({ ok: true });
});
