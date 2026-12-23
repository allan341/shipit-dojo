import { requireUser, HttpError } from "@/lib/auth";
import { intParam, route } from "@/lib/api";
import { run } from "@/lib/db";
import { getCallFor } from "@/lib/calls";
import { getPersona } from "@/content/personas";
import type { Turn } from "@/lib/types";
import { llmMode, prewarmPersona } from "@/lib/llm";
import { personaSystemPrompt } from "@/lib/prompts";

export const POST = route<RouteContext<"/api/calls/[id]/start">>(async (_req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const c = getCallFor(user, id);
  if (c.user_id !== user.id) throw new HttpError(403, "Solo quien hace el llamado puede iniciarlo");
  if (c.status !== "ready") throw new HttpError(409, "Este llamado ya se hizo. Crea uno nuevo para repetir.");
  const p = getPersona(c.persona_id)!;
  const turns: Turn[] = [{ i: 0, role: "prospect", text: p.openingLine, t: 0 }];
  const firstUser = "(0:00 de llamado) Suena tu teléfono y contestas.";
  const llm = [
    { role: "user", content: firstUser },
    { role: "assistant", content: p.openingLine },
  ];
  run(
    "UPDATE calls SET status = 'live', started_at = ?, transcript = ?, llm_messages = ? WHERE id = ?",
    Date.now(),
    JSON.stringify(turns),
    JSON.stringify(llm),
    id,
  );
  // Mientras el hunter escucha el saludo y arma su primera frase, se deja el prompt en cache.
  if (llmMode() === "anthropic") void prewarmPersona(personaSystemPrompt(p, c.mood), firstUser);
  return Response.json({ ok: true, opening: p.openingLine });
});
