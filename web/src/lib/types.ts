export interface Turn {
  i: number;
  role: "hunter" | "prospect" | "event";
  text: string;
  /** segundos desde que contestó el prospecto */
  t: number;
  /** duración del audio del turno (hunter) en segundos */
  dur?: number;
  /** nota de contexto: silencio, interrupción por impaciencia, etc. */
  note?: string;
  /** archivo de audio del hunter (data/audio/<call>/<archivo>) */
  audio?: string;
  /** reconocimiento rápido (Chrome): el texto aún espera la versión de Whisper */
  pending?: boolean;
  /** el texto ya es el de Whisper; `fast` guarda lo que entendió Chrome durante la conversación */
  fixed?: boolean;
  fast?: string;
}

export interface CallMetrics {
  durationSec: number;
  hunterTurns: number;
  hunterWords: number;
  hunterTalkSec: number;
  prospectTalkSecEst: number;
  hunterTalkShare: number; // 0-1
  longestHunterTurnSec: number;
  longestHunterTurnWords: number;
  wordsPerMinute: number | null;
  fillerCount: number;
  fillersPerMinute: number | null;
  fillerBreakdown: Record<string, number>;
  questions: number;
  firstQuestionAtSec: number | null;
  priceMentionAtSec: number | null;
  impatienceInterruptions: number;
  longSilences: number;
  hungUpBy: "hunter" | "prospect" | null;
}

export interface CriterionScore {
  id: string;
  nombre: string;
  puntaje: number;
  evidencia: string;
  justificacion: string;
  que_decir_en_vez: string;
}

export interface EvaluationResult {
  resumen: string;
  resultado_llamado: string;
  fallas: { momento: string; cita: string; problema: string; gravedad: "leve" | "media" | "grave" }[];
  aciertos: { momento: string; cita: string; por_que: string }[];
  criterios: CriterionScore[];
  foco_personal: { aplica: boolean; cumplido: boolean; puntaje: number; comentario: string };
  datos_obtenidos: {
    decisor: string;
    courier_actual: string;
    volumen: string;
    same_day_o_local: string;
    motivo_no: string;
    proximo_paso: string;
  };
  momento_clave: { momento: string; que_paso: string; alternativa: string };
  ejercicio_siguiente: string;
}

export interface RubricItem {
  id: string;
  name: string;
  description: string;
  anchors?: Record<string, string>;
  weight: number;
}
