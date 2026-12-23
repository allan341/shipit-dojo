import { requireUser, HttpError } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { applyWhisperFix, getCallFor } from "@/lib/calls";

// Corrección de un turno del hunter: durante el llamado se usa el texto rápido de Chrome para no hacer
// esperar al cliente; cuando Whisper termina, su transcripción (más precisa) reemplaza ese texto
// para la evaluación y para lo que ve el coach.
export const POST = route<RouteContext<"/api/calls/[id]/fix-turn">>(async (req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const c = getCallFor(user, id);
  if (c.user_id !== user.id) throw new HttpError(403, "No es tu llamado");
  const b = await body<{ i?: number; text?: string; audio?: string; duration?: number }>(req);
  const i = Number(b.i);
  if (!Number.isInteger(i) || i < 0) throw new HttpError(400, "Turno inválido");
  const ok = applyWhisperFix(id, i, {
    text: typeof b.text === "string" ? b.text : undefined,
    audio: typeof b.audio === "string" ? b.audio : undefined,
    duration: typeof b.duration === "number" ? b.duration : undefined,
  });
  return Response.json({ ok });
});
