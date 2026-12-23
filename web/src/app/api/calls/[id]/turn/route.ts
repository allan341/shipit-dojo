import { one } from "@/lib/db";
import { requireUser, HttpError } from "@/lib/auth";
import { body, intParam, route } from "@/lib/api";
import { getCallFor, saveTranscript } from "@/lib/calls";
import { getPersona } from "@/content/personas";
import { HANGUP_TOKEN, hunterTurnMessage, personaSystemPrompt } from "@/lib/prompts";
import { llmMode, streamPersonaReply } from "@/lib/llm";
import { demoPersonaReply } from "@/lib/demo";
import { finishCall } from "@/lib/finish";
import type { Turn } from "@/lib/types";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";

// Un turno a la vez por llamado: si el hunter interrumpe, el turno nuevo espera a que el anterior
// termine de guardarse, así el historial que recibe el modelo nunca se pisa.
const inflight = new Map<number, Promise<void>>();

interface TurnBody {
  text?: string;
  t?: number;
  dur?: number;
  silenceSec?: number;
  cutByImpatience?: boolean;
  audio?: string;
  interruptedProspect?: boolean;
  /** el texto viene del reconocimiento rápido de Chrome; Whisper lo corregirá después */
  sttPending?: boolean;
}

/** Limpia lo que no se debe leer en voz alta. */
function clean(text: string) {
  return text
    .replace(HANGUP_TOKEN, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\*[^*]*\*/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[«»"“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const POST = route<RouteContext<"/api/calls/[id]/turn">>(async (req, ctx) => {
  const user = await requireUser();
  const id = intParam((await ctx.params).id);
  const b = await body<TurnBody>(req);
  const prev = inflight.get(id);
  if (prev) await Promise.race([prev, new Promise((r) => setTimeout(r, 60000))]);
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  inflight.set(id, mine);
  const done = () => {
    release();
    if (inflight.get(id) === mine) inflight.delete(id);
  };
  let c;
  try {
    c = getCallFor(user, id);
    if (c.user_id !== user.id) throw new HttpError(403, "No es tu llamado");
    if (c.status !== "live") throw new HttpError(409, "El llamado no está en curso");
  } catch (e) {
    done();
    throw e;
  }
  const p = getPersona(c.persona_id)!;
  const text = (b.text ?? "").trim();
  const t = Math.max(0, Number(b.t ?? (Date.now() - (c.started_at ?? Date.now())) / 1000));

  const turns = JSON.parse(c.transcript) as Turn[];
  const llm = JSON.parse(c.llm_messages) as BetaMessageParam[];

  if (!text && b.silenceSec) {
    turns.push({ i: turns.length, role: "event", text: `silencio del hunter de ${Math.round(b.silenceSec)} s`, t });
  } else if (text) {
    turns.push({
      i: turns.length,
      role: "hunter",
      text,
      t,
      dur: b.dur,
      audio: b.audio,
      pending: b.sttPending || undefined,
      note: [b.cutByImpatience ? "el prospecto lo interrumpió por monólogo largo" : "", b.interruptedProspect ? "el hunter interrumpió al prospecto" : ""].filter(Boolean).join("; ") || undefined,
    });
  } else {
    done();
    throw new HttpError(400, "Turno vacío");
  }
  // Se guarda altiro: si el hunter cuelga mientras el cliente piensa, su último turno igual queda para la evaluación.
  saveTranscript(id, turns);
  const savedIndex = turns.length - 1;
  llm.push({ role: "user", content: hunterTurnMessage({ text, t, silenceSec: b.silenceSec, cutByImpatience: b.cutByImpatience, talkSec: b.dur, interruptedProspect: b.interruptedProspect }) });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // Si el hunter cuelga mientras el cliente responde, el navegador cierra la conexión: no hay que caerse por eso.
      let open = true;
      const send = (o: unknown) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(o) + "\n"));
        } catch {
          open = false;
        }
      };
      // Índice del turno guardado: el navegador lo usa para mandar la corrección de Whisper.
      send({ type: "saved", i: savedIndex });
      let full = "";
      let content: unknown = null;
      try {
        if (llmMode() === "demo") {
          full = demoPersonaReply(p, turns, text);
          await new Promise((r) => setTimeout(r, 400));
          send({ type: "delta", text: full });
          content = full;
        } else {
          for await (const ev of streamPersonaReply(personaSystemPrompt(p, c.mood), llm, `llamado ${id} turno ${turns.length}`)) {
            if (ev.type === "delta") send({ type: "delta", text: ev.text });
            else {
              full = ev.text;
              content = ev.content;
              if (ev.refused || !full.trim()) {
                full = "Oye, se está cortando… te llamo después. [CUELGA]";
                content = full;
              }
            }
          }
        }
        // Si el hunter ya colgó mientras el cliente respondía, esa respuesta nunca se escuchó: no se guarda.
        if (one<{ status: string }>("SELECT status FROM calls WHERE id = ?", id)?.status !== "live") return;
        const hangup = full.includes(HANGUP_TOKEN);
        const said = clean(full) || (hangup ? "Ya, chao." : "¿Aló?");
        const replyT = Math.max(t + (b.dur ?? 0), (Date.now() - (c.started_at ?? Date.now())) / 1000);
        turns.push({ i: turns.length, role: "prospect", text: said, t: Math.round(replyT * 10) / 10 });
        llm.push({ role: "assistant", content } as BetaMessageParam);
        saveTranscript(id, turns, llm);
        if (hangup) {
          turns.push({ i: turns.length, role: "event", text: "el prospecto colgó", t: Math.round(replyT * 10) / 10 });
          finishCall(id, c.started_at, "prospect_hangup", turns);
        }
        send({ type: "done", text: said, hangup });
      } catch (e) {
        console.error("Error en turno", e);
        // Se guarda el turno del hunter aunque el personaje falle, para no perder la transcripción;
        // se saca del historial del modelo para que el próximo turno siga siendo válido.
        llm.pop();
        saveTranscript(id, turns);
        send({ type: "error", error: e instanceof Error ? e.message : "Error" });
      } finally {
        done();
        try {
          controller.close();
        } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
});
