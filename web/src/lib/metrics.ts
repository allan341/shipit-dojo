import type { CallMetrics, Turn } from "./types";

// Muletillas típicas en español de Chile. Se cuentan solo en lo que dice el hunter.
const FILLERS: [string, RegExp][] = [
  ["eh", /\b(e+h+|e{2,}|ehm+|em+)\b/giu],
  ["mm", /\b(m{2,}|mmm+h?)\b/giu],
  ["este", /\beste\b(?=\s*[,.…]|\s+(eh|este|o sea|bueno)\b)/giu],
  ["o sea", /\bo sea\b/giu],
  ["como que", /\bcomo que\b/giu],
  ["bueno", /(^|[.,…]\s*)bueno\b/giu],
  ["cachai", /\bcach[aá]i\b/giu],
  ["igual", /\bigual\b(?!\s+(que|a)\b)/giu],
  ["onda", /\bonda\b/giu],
  ["po", /\bpo\b/giu],
];

function words(text: string) {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function countFillers(text: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [name, re] of FILLERS) {
    const n = (text.match(re) || []).length;
    if (n) out[name] = n;
  }
  // repeticiones tipo "de, de" o "la la"
  const reps = (text.match(/\b(\p{L}{1,6})[,\s]+\1\b/giu) || []).length;
  if (reps) out["repeticiones"] = reps;
  return out;
}

const PRICE_RE = /(2[.\s]?900|dos mil novecientos|\$\s?\d|precio|cuesta|tarifa|iva)/i;

export function computeMetrics(turns: Turn[], durationSec: number, endReason: string | null): CallMetrics {
  const hunter = turns.filter((t) => t.role === "hunter" && t.text.trim());
  const prospect = turns.filter((t) => t.role === "prospect");
  let hunterWords = 0;
  let hunterTalkSec = 0;
  let longestSec = 0;
  let longestWords = 0;
  const fillerBreakdown: Record<string, number> = {};
  let questions = 0;
  let firstQuestionAtSec: number | null = null;
  let priceMentionAtSec: number | null = null;

  for (const t of hunter) {
    const w = words(t.text);
    hunterWords += w;
    const dur = t.dur ?? w / 2.6; // estimación si no hay audio
    hunterTalkSec += dur;
    if (dur > longestSec) {
      longestSec = dur;
      longestWords = w;
    }
    for (const [k, v] of Object.entries(countFillers(t.text))) fillerBreakdown[k] = (fillerBreakdown[k] ?? 0) + v;
    const q = (t.text.match(/\?/g) || []).length;
    questions += q;
    if (q && firstQuestionAtSec == null) firstQuestionAtSec = t.t;
    if (priceMentionAtSec == null && PRICE_RE.test(t.text)) priceMentionAtSec = t.t;
  }

  const prospectWords = prospect.reduce((a, t) => a + words(t.text), 0);
  const prospectTalkSecEst = prospectWords / 2.6;
  const fillerCount = Object.values(fillerBreakdown).reduce((a, b) => a + b, 0);
  const talkMin = hunterTalkSec / 60;

  return {
    durationSec,
    hunterTurns: hunter.length,
    hunterWords,
    hunterTalkSec,
    prospectTalkSecEst,
    hunterTalkShare: hunterTalkSec + prospectTalkSecEst > 0 ? hunterTalkSec / (hunterTalkSec + prospectTalkSecEst) : 0,
    longestHunterTurnSec: longestSec,
    longestHunterTurnWords: longestWords,
    wordsPerMinute: talkMin > 0.1 ? hunterWords / talkMin : null,
    fillerCount,
    fillersPerMinute: talkMin > 0.1 ? fillerCount / talkMin : null,
    fillerBreakdown,
    questions,
    firstQuestionAtSec,
    priceMentionAtSec,
    impatienceInterruptions: turns.filter((t) => t.role === "hunter" && t.note?.includes("lo interrumpió por monólogo")).length,
    longSilences: turns.filter((t) => t.role === "event" && t.text.includes("silencio")).length,
    hungUpBy: endReason === "prospect_hangup" ? "prospect" : endReason === "hunter_hangup" ? "hunter" : null,
  };
}
