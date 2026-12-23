// "Modo demo": sin API key, la app responde con reglas simples para poder explorarla.
// NO representa la calidad real (eso lo da Claude Opus 5.5 con la API key).

import type { Persona } from "@/content/personas";
import type { CallMetrics, EvaluationResult, RubricItem, Turn } from "./types";

const DAY_HOUR = /(lunes|martes|mi[eé]rcoles|jueves|viernes)[^.?!]{0,25}?(\d{1,2}|once|doce|diez|nueve|tres|cuatro|cinco)/gi;

function emailOf(p: Persona) {
  return `${p.name.split(" ")[0].toLowerCase()}@${p.store.name.toLowerCase().replace(/[^a-z]+/g, "")}.cl`;
}

export function demoPersonaReply(p: Persona, history: Turn[], hunterText: string): string {
  const hunterTurns = history.filter((t) => t.role === "hunter").length;
  const said = history.filter((t) => t.role === "prospect").map((t) => t.text);
  const lower = hunterText.toLowerCase();
  const accepted = said.some((s) => s.includes("me sirve"));
  if (accepted) return "Perfecto, quedamos así entonces. Gracias, chao. [CUELGA]";
  if (!hunterText.trim()) return "¿Aló? ¿Sigues ahí?";
  if ((lower.match(DAY_HOUR) || []).length >= 1) {
    if (p.difficulty === "dificil" && hunterTurns < 4) return "Mira, no sé. ¿Por qué tendría que darte media hora?";
    return `Ya, dale, el primero me sirve. Mándame la invitación a ${emailOf(p)}.`;
  }
  if (/precio|cuesta|2\.?900|tarifa/.test(lower)) return p.objections.find((o) => /cuest|cobr|precio|4\.000|fee|mensual/i.test(o.says))?.says ?? "¿Y eso cuánto sale?";
  const idx = Math.min(hunterTurns - 1, p.objections.length - 1);
  if (hunterTurns === 1) return /pillo|momento|minutos/.test(lower) ? "Ya, cuéntame, pero rápido." : "¿Ya…? ¿De qué se trata?";
  if (hunterTurns >= 7) return "Oye, me tengo que ir. Mándame un correo mejor. Chao. [CUELGA]";
  return p.objections[Math.max(0, idx)]?.says ?? "Ya… ¿y?";
}

export function demoEvaluation(turns: Turn[], rubric: RubricItem[], m: CallMetrics, p: Persona, personalNote: string): EvaluationResult {
  const hunter = turns.filter((t) => t.role === "hunter");
  const all = hunter.map((t) => t.text.toLowerCase()).join(" ");
  const first = hunter[0]?.text ?? "";
  const meeting = (all.match(DAY_HOUR) || []).length > 0;
  const checks: Record<string, boolean> = {
    permiso: /pillo|momento|minutos/.test(all),
    gancho: /vi que|estuve mirando|mirando/.test(all),
    tres_dolores: /(demora|pierden ventas).*(tarifa|caro).*(d[oó]nde est[aá])/s.test(all),
    pregunta_silencio: /te pasa alguna/.test(all),
    guion: /pillo|momento/.test(first.toLowerCase()) && /te pasa alguna/.test(all),
    escucha: m.questions >= 2,
    valor_antes_precio: m.priceMentionAtSec == null || m.priceMentionAtSec > 30,
    objeciones: hunter.length >= 3,
    cierre: meeting,
    confirmacion: /correo|mail/.test(all) && meeting,
    informacion: /courier|pedidos|al mes/.test(all),
    fluidez: (m.fillersPerMinute ?? 0) < 4,
    brevedad: m.longestHunterTurnSec < 25,
    veracidad: true,
    conseguir_reunion: meeting,
    tono: true,
    juicio: true,
    custom: false,
  };
  const quote = (s: string) => (s.length > 90 ? s.slice(0, 90) + "…" : s);
  return {
    resumen: "MODO DEMO: evaluación simulada con reglas simples (sin Claude). Configura la API key para la evaluación real.",
    resultado_llamado: meeting ? "reunion_agendada" : "sin_resultado",
    fallas: rubric
      .filter((r) => !checks[r.id])
      .map((r) => ({ momento: "0:00", cita: quote(first), problema: `No se observó: ${r.name}`, gravedad: "media" as const })),
    aciertos: rubric.filter((r) => checks[r.id]).map((r) => ({ momento: "0:00", cita: quote(first), por_que: r.name })),
    criterios: rubric.map((r) => ({
      id: r.id,
      nombre: r.name,
      puntaje: checks[r.id] ? 7 : 3,
      evidencia: checks[r.id] ? quote(first) : "SIN EVIDENCIA",
      justificacion: "Regla simple del modo demo.",
      que_decir_en_vez: "—",
    })),
    foco_personal: personalNote
      ? { aplica: true, cumplido: (m.fillersPerMinute ?? 0) < 4, puntaje: 5, comentario: "Modo demo." }
      : { aplica: false, cumplido: true, puntaje: 0, comentario: "" },
    datos_obtenidos: {
      decisor: "no obtenido",
      courier_actual: /courier|blue|starken|chilexpress/.test(all) ? "preguntado" : "no obtenido",
      volumen: /pedidos|al mes/.test(all) ? "preguntado" : "no obtenido",
      same_day_o_local: "no obtenido",
      motivo_no: "no obtenido",
      proximo_paso: meeting ? "reunión" : "no obtenido",
    },
    momento_clave: { momento: "0:00", que_paso: "Modo demo", alternativa: p.idealOutcome },
    ejercicio_siguiente: "Repite el comercial de 30 segundos con las 4 piezas.",
  };
}
