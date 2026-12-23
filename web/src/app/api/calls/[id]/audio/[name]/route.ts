import fs from "node:fs";
import path from "node:path";
import { requireUser, HttpError } from "@/lib/auth";
import { intParam, route } from "@/lib/api";
import { getCallFor } from "@/lib/calls";
import { DATA_DIR } from "@/lib/db";

export const GET = route<RouteContext<"/api/calls/[id]/audio/[name]">>(async (_req, ctx) => {
  const user = await requireUser();
  const { id: rawId, name } = await ctx.params;
  const id = intParam(rawId);
  getCallFor(user, id);
  if (!/^[\w.-]+$/.test(name)) throw new HttpError(400, "Nombre inválido");
  const file = path.join(DATA_DIR, "audio", String(id), name);
  if (!fs.existsSync(file)) throw new HttpError(404, "Audio no encontrado");
  const type = name.endsWith(".ogg") ? "audio/ogg" : name.endsWith(".mp4") ? "audio/mp4" : name.endsWith(".wav") ? "audio/wav" : "audio/webm";
  return new Response(fs.readFileSync(file), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
});
