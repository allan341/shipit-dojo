"use client";
import Link from "next/link";
import { useState } from "react";
import { api, clock, fdate } from "@/lib/client";
import { Badge, Bar10, DifficultyBadge, OutcomeBadge, ScoreRing } from "@/components/ui";
import type { EvaluationResult, CallMetrics, Turn } from "@/lib/types";

interface Props {
  callId: number;
  me: { id: number; role: string };
  call: { user_id: number; owner?: string; duration_sec: number | null; transcript: Turn[]; metrics: CallMetrics | null; created_at: number; mood?: string; end_reason: string | null };
  persona: {
    id: string;
    name: string;
    role: string;
    difficulty: string;
    store: { name: string; rubro: string };
    pains?: { surface: string; hidden: string };
    idealOutcome?: string;
    objections?: { says: string; resolvesIf: string }[];
    acceptsMeetingIf?: string;
  };
  assignment: { id: number; title: string; focus_name?: string; strictness_name?: string; personal_note?: string } | null;
  evaluation: {
    score: number;
    passed: number;
    model: string;
    strictness: number;
    created_at: number;
    personal_ok: number | null;
    result: EvaluationResult;
    rubric: { rubric: { id: string; name: string; weight: number }[]; minScore: number; personalNote: string };
  };
  comments: { id: number; turn_index: number | null; text: string; created_at: number; name: string }[];
  onReload: () => void;
  onRepeat: (sameAssignment: boolean) => void;
}

const STRICT = ["", "Motivador", "Justo", "Exigente", "Muy exigente", "Implacable"];

export default function CallResults(p: Props) {
  const r = p.evaluation.result;
  const m = p.call.metrics;
  const [comment, setComment] = useState("");
  const [commentTurn, setCommentTurn] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const weights = new Map(p.evaluation.rubric.rubric.map((x) => [x.id, x.weight]));

  async function addComment() {
    if (!comment.trim()) return;
    setBusy(true);
    await api(`/api/calls/${p.callId}/comments`, { body: { text: comment, turnIndex: commentTurn } });
    setComment("");
    setCommentTurn(null);
    setBusy(false);
    p.onReload();
  }

  async function reevaluate() {
    setBusy(true);
    await api(`/api/calls/${p.callId}/evaluate`, { method: "POST" });
    setBusy(false);
    p.onReload();
  }

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing score={p.evaluation.score} />
          <div className="flex-1 min-w-[240px]">
            <div className="flex flex-wrap items-center gap-2">
              {p.evaluation.passed ? <Badge tone="green">✓ Aprobado</Badge> : <Badge tone="red">✗ No aprobado</Badge>}
              <OutcomeBadge o={r.resultado_llamado} />
              <DifficultyBadge d={p.persona.difficulty} />
              <Badge tone="navy">Evaluador {STRICT[p.evaluation.strictness]}</Badge>
            </div>
            <h1 className="mt-2 text-xl font-bold text-navy">
              {p.call.owner ? `${p.call.owner} → ` : ""}
              {p.persona.name} · {p.persona.store.name}
            </h1>
            <p className="text-sm text-slate-500">
              {fdate(p.call.created_at)} · duración {clock(p.call.duration_sec)} · mínimo para aprobar {p.evaluation.rubric.minScore}
              {p.assignment ? ` · tarea “${p.assignment.title}”` : " · práctica libre"}
            </p>
            <p className="mt-3 text-[15px] text-slate-800">{r.resumen}</p>
          </div>
          <div className="flex flex-col gap-2">
            {p.me.id === p.call.user_id && (
              <>
                <button className="btn-primary" onClick={() => p.onRepeat(true)}>
                  ↻ Repetir con {p.persona.name.split(" ")[0]}
                </button>
                {p.assignment && (
                  <Link className="btn-ghost" href={`/inicio`}>
                    Volver a mis tareas
                  </Link>
                )}
              </>
            )}
            {p.me.role === "coach" && (
              <button className="btn-ghost" onClick={reevaluate} disabled={busy}>
                Volver a evaluar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {r.foco_personal.aplica && (
          <div className={`card p-5 ${r.foco_personal.cumplido ? "border-emerald-200" : "border-red-200"}`}>
            <div className="label">Foco personal</div>
            <p className="text-sm text-slate-600 italic">“{p.evaluation.rubric.personalNote}”</p>
            <div className="mt-2 flex items-center gap-2">
              {r.foco_personal.cumplido ? <Badge tone="green">Cumplido</Badge> : <Badge tone="red">No cumplido</Badge>}
              <Bar10 value={r.foco_personal.puntaje} />
            </div>
            <p className="mt-2 text-sm">{r.foco_personal.comentario}</p>
          </div>
        )}
        <div className="card p-5">
          <div className="label">Momento clave ({r.momento_clave.momento})</div>
          <p className="text-sm">{r.momento_clave.que_paso}</p>
          <p className="mt-2 text-sm text-emerald-800">
            <b>Mejor:</b> {r.momento_clave.alternativa}
          </p>
        </div>
        <div className="card p-5 bg-blue-50/50">
          <div className="label">Para tu próximo llamado</div>
          <p className="text-sm">{r.ejercicio_siguiente}</p>
        </div>
      </div>

      {/* Criterios */}
      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-3 font-semibold text-navy">Criterios de la semana</div>
        <div className="divide-y divide-slate-100">
          {r.criterios.map((c) => (
            <details key={c.id} className="group px-5 py-3">
              <summary className="flex cursor-pointer list-none items-center gap-4">
                <span className="flex-1 text-sm font-medium">
                  {c.nombre} <span className="text-xs text-slate-400">· peso {weights.get(c.id) ?? 1}</span>
                </span>
                <Bar10 value={c.puntaje} />
                <span className="text-slate-400 group-open:rotate-90 transition">›</span>
              </summary>
              <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
                <div>
                  <div className="label">Evidencia</div>
                  <p className={c.evidencia.toUpperCase().startsWith("SIN EVIDENCIA") ? "text-red-600" : "italic text-slate-700"}>{c.evidencia}</p>
                </div>
                <div>
                  <div className="label">Por qué</div>
                  <p>{c.justificacion}</p>
                </div>
                <div>
                  <div className="label">Qué decir en vez</div>
                  <p className="text-emerald-800">{c.que_decir_en_vez}</p>
                </div>
              </div>
            </details>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="font-semibold text-navy">Errores ({r.fallas.length})</div>
          <ul className="mt-3 space-y-3">
            {r.fallas.map((f, i) => (
              <li key={i} className="text-sm">
                <div className="flex items-center gap-2">
                  <Badge tone={f.gravedad === "grave" ? "red" : f.gravedad === "media" ? "amber" : "slate"}>{f.gravedad}</Badge>
                  <span className="font-mono text-xs text-slate-400">{f.momento}</span>
                </div>
                {f.cita === "OMISIÓN" ? (
                  <p className="mt-1 text-xs font-semibold uppercase text-slate-500">No lo hiciste</p>
                ) : (
                  f.cita && <p className="mt-1 italic text-slate-500">“{f.cita}”</p>
                )}
                <p className="mt-0.5">{f.problema}</p>
              </li>
            ))}
            {!r.fallas.length && <li className="text-sm text-slate-500">Sin errores relevantes.</li>}
          </ul>
        </div>
        <div className="card p-5">
          <div className="font-semibold text-navy">Lo que hiciste bien ({r.aciertos.length})</div>
          <ul className="mt-3 space-y-3">
            {r.aciertos.map((a, i) => (
              <li key={i} className="text-sm">
                <span className="font-mono text-xs text-slate-400">{a.momento}</span>
                {a.cita && <p className="italic text-slate-500">“{a.cita}”</p>}
                <p>{a.por_que}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="font-semibold text-navy">Información que te llevaste</div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {(
              [
                ["Quién decide", r.datos_obtenidos.decisor],
                ["Courier actual", r.datos_obtenidos.courier_actual],
                ["Pedidos/mes", r.datos_obtenidos.volumen],
                ["Same day / local", r.datos_obtenidos.same_day_o_local],
                ["Motivo del no", r.datos_obtenidos.motivo_no],
                ["Próximo paso", r.datos_obtenidos.proximo_paso],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-slate-500">{k}</dt>
                <dd className={/no obtenido/i.test(v) ? "text-slate-400" : ""}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {m && (
          <div className="card p-5">
            <div className="font-semibold text-navy">Métricas del llamado</div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <Metric k="Tú hablaste" v={`${Math.round(m.hunterTalkShare * 100)}%`} warn={m.hunterTalkShare > 0.65} />
              <Metric k="Turno más largo" v={`${Math.round(m.longestHunterTurnSec)} s`} warn={m.longestHunterTurnSec > 25} />
              <Metric k="Muletillas" v={`${m.fillerCount}${m.fillersPerMinute != null ? ` (${m.fillersPerMinute.toFixed(1)}/min)` : ""}`} warn={(m.fillersPerMinute ?? 0) > 4} />
              <Metric k="Ritmo" v={m.wordsPerMinute ? `${Math.round(m.wordsPerMinute)} pal/min` : "—"} warn={(m.wordsPerMinute ?? 150) > 190} />
              <Metric k="Preguntas" v={String(m.questions)} warn={m.questions === 0} />
              <Metric k="Precio mencionado" v={m.priceMentionAtSec != null ? clock(m.priceMentionAtSec) : "no"} warn={m.priceMentionAtSec != null && m.priceMentionAtSec < 30} />
            </dl>
            {Object.keys(m.fillerBreakdown).length > 0 && (
              <p className="mt-3 text-xs text-slate-500">
                Detalle muletillas: {Object.entries(m.fillerBreakdown).map(([k, v]) => `“${k}” ×${v}`).join(", ")}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Lo que no sabías */}
      {p.persona.pains && (
        <div className="card p-5 bg-slate-50">
          <div className="font-semibold text-navy">Detrás del cliente (lo que no sabías)</div>
          <div className="mt-3 grid gap-4 text-sm md:grid-cols-2">
            <div>
              <div className="label">Dolor escondido</div>
              <p>{p.persona.pains.hidden}</p>
              {p.call.mood && <p className="mt-2 text-xs text-slate-500">Ánimo en este llamado: {p.call.mood}</p>}
            </div>
            <div>
              <div className="label">Buen resultado con este cliente</div>
              <p>{p.persona.idealOutcome}</p>
            </div>
          </div>
        </div>
      )}

      {/* Transcripción */}
      <div className="card p-5">
        <div className="font-semibold text-navy">Transcripción</div>
        <div className="mt-4 space-y-2">
          {p.call.transcript.map((t) => {
            const cs = p.comments.filter((c) => c.turn_index === t.i);
            return (
              <div key={t.i}>
                <div className={`flex gap-3 ${t.role === "event" ? "justify-center" : ""}`}>
                  {t.role !== "event" && <span className="w-12 shrink-0 pt-1 font-mono text-xs text-slate-400">{clock(t.t)}</span>}
                  <div
                    className={`group relative rounded-2xl px-3 py-2 text-sm ${
                      t.role === "hunter" ? "bg-blue-50 text-navy" : t.role === "event" ? "text-xs italic text-slate-400" : "bg-slate-100"
                    }`}
                  >
                    {t.role !== "event" && <div className="text-[11px] font-semibold text-slate-500">{t.role === "hunter" ? p.call.owner ?? "Hunter" : p.persona.name}</div>}
                    {t.text}
                    {t.note && <div className="mt-1 text-[11px] text-amber-700">⚑ {t.note}</div>}
                    {t.audio && <audio className="mt-1 h-8" controls preload="none" src={`/api/calls/${p.callId}/audio/${t.audio}`} />}
                    {p.me.role === "coach" && t.role !== "event" && (
                      <button className="ml-2 text-[11px] text-star opacity-0 group-hover:opacity-100" onClick={() => setCommentTurn(t.i)}>
                        comentar
                      </button>
                    )}
                  </div>
                </div>
                {cs.map((c) => (
                  <div key={c.id} className="ml-16 mt-1 rounded-xl border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm">
                    <b>{c.name}:</b> {c.text}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Comentarios del coach */}
      <div className="card p-5">
        <div className="font-semibold text-navy">Comentarios</div>
        <div className="mt-3 space-y-2">
          {p.comments
            .filter((c) => c.turn_index == null)
            .map((c) => (
              <div key={c.id} className="rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <b>{c.name}</b> <span className="text-xs text-slate-400">{fdate(c.created_at)}</span>
                <p>{c.text}</p>
              </div>
            ))}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            className="input"
            placeholder={commentTurn != null ? `Comentario sobre el turno ${clock(p.call.transcript[commentTurn]?.t)}…` : "Escribe un comentario para el hunter…"}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addComment()}
          />
          {commentTurn != null && (
            <button className="btn-ghost" onClick={() => setCommentTurn(null)}>
              ✕
            </button>
          )}
          <button className="btn-dark" onClick={addComment} disabled={busy || !comment.trim()}>
            Comentar
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-400">Evaluado por {p.evaluation.model} · {fdate(p.evaluation.created_at)}</p>
      </div>
    </div>
  );
}

function Metric({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className={`rounded-xl px-3 py-2 ${warn ? "bg-red-50" : "bg-slate-50"}`}>
      <div className="text-xs text-slate-500">{k}</div>
      <div className={`font-semibold ${warn ? "text-red-700" : "text-navy"}`}>{v}</div>
    </div>
  );
}
