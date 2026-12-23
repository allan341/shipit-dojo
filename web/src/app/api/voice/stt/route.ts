import fs from "node:fs";
import path from "node:path";
import { requireUser, HttpError } from "@/lib/auth";
import { route } from "@/lib/api";
import { getCallFor } from "@/lib/calls";
import { DATA_DIR } from "@/lib/db";
import { VOICE_URL } from "@/lib/voice";

// Recibe el audio de un turno del hunter, lo guarda (para que el coach lo escuche) y lo transcribe.
export const POST = route(async (req) => {
  const user = await requireUser();
  const form = await req.formData();
  const audio = form.get("audio");
  const callId = Number(form.get("callId"));
  if (!(audio instanceof Blob) || !audio.size) throw new HttpError(400, "Falta el audio");
  const c = getCallFor(user, callId);
  if (c.user_id !== user.id) throw new HttpError(403, "No es tu llamado");
  const ext = audio.type.includes("ogg") ? "ogg" : audio.type.includes("mp4") ? "mp4" : audio.type.includes("wav") ? "wav" : "webm";
  const dir = path.join(DATA_DIR, "audio", String(callId));
  fs.mkdirSync(dir, { recursive: true });
  const name = `t${Date.now()}.${ext}`;
  const buf = Buffer.from(await audio.arrayBuffer());
  fs.writeFileSync(path.join(dir, name), buf);
  const fd = new FormData();
  fd.append("file", new Blob([buf], { type: audio.type || "audio/webm" }), name);
  const r = await fetch(`${VOICE_URL}/stt`, { method: "POST", body: fd }).catch(() => null);
  if (!r || !r.ok) throw new HttpError(502, "El servicio de voz no responde. ¿Está corriendo? (ver README)");
  const j = (await r.json()) as { text: string; duration: number };
  return Response.json({ text: j.text, duration: j.duration, audio: name });
});
