import { requireCoach } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { changesAsText, KIND_LABEL, listChanges } from "@/lib/changes";
import { askAboutChanges, llmMode } from "@/lib/llm";

export const POST = route(async (req) => {
  await requireCoach();
  const b = await body<{ question?: string }>(req);
  const q = (b.question ?? "").trim().slice(0, 500);
  if (!q) return Response.json({ error: "Escribe una pregunta" }, { status: 400 });
  const list = listChanges();

  if (llmMode() === "demo") {
    const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const hits = list.filter((c) => words.some((w) => `${c.summary} ${c.detail} ${KIND_LABEL[c.kind]}`.toLowerCase().includes(w))).slice(0, 5);
    const answer = hits.length
      ? "Modo demo (sin IA). Estos cambios coinciden con tu pregunta:\n" + changesAsText(hits)
      : "Modo demo (sin IA): no encontré cambios con esas palabras.";
    return Response.json({ answer });
  }

  const now = new Date().toLocaleString("es-CL", { timeZone: "America/Santiago", dateStyle: "full", timeStyle: "short" });
  const system = `Eres el asistente del registro de cambios del Dojo Shipit, un simulador de llamados en frío para entrenar a los hunters (vendedores) de Shipit.
Respondes preguntas de la head of sales o de Allan sobre QUÉ cambió, CUÁNDO y QUIÉN lo cambió, usando solo el registro de abajo.

Reglas:
- Responde en español de Chile, simple y corto (2 a 5 frases o una lista breve). Nada de jerga técnica.
- Da fechas concretas (día y mes; hora si importa) y quién hizo el cambio.
- Si el registro no tiene la respuesta, dilo claramente; no inventes.
- "Actualización de la app" = cambios en el programa (los hace Allan). "Ajustes", "Usuarios" y "Tareas" = cambios hechos dentro de la app por un coach.
- Hoy es ${now}.

REGISTRO DE CAMBIOS (del más nuevo al más antiguo):
${changesAsText(list)}`;
  const answer = await askAboutChanges(system, q);
  return Response.json({ answer });
});
