"use client";
import { useEffect, useRef, useState } from "react";
import { CallEngine, type Phase } from "@/lib/callEngine";
import { api, clock } from "@/lib/client";
import { DifficultyBadge, Badge } from "@/components/ui";

export interface CallPersona {
  id: string;
  name: string;
  role: string;
  difficulty: string;
  gender: "female" | "male";
  age: number;
  patienceSeconds?: number;
  store: { name: string; rubro: string; platform: string; city: string; monthlyOrders: string; currentSolution: string; hasLocal: boolean };
  brief: string[];
}

export interface CallAssignment {
  title: string;
  instructions: string;
  focus_name?: string;
  strictness_name?: string;
  custom_criterion?: string;
  personal_note?: string;
}

interface VoiceCfg {
  settings: { tts_engine: string; stt_engine: string; silence_ms: number; hands_free: boolean; backchannel?: boolean };
  service: { ok: boolean };
}

const PHASE_LABEL: Record<Phase, string> = {
  idle: "Listo para marcar",
  connecting: "Conectando micrófono…",
  ringing: "Llamando…",
  prospect: "Está hablando",
  listening: "Te escucha — habla",
  hunter: "Hablando…",
  thinking: "…",
  ended: "Llamado terminado",
};

export default function CallScreen({
  callId,
  persona,
  assignment,
  onEnded,
}: {
  callId: number;
  persona: CallPersona;
  assignment: CallAssignment | null;
  onEnded: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [turns, setTurns] = useState<{ role: string; text: string; partial?: boolean }[]>([]);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [cfg, setCfg] = useState<VoiceCfg | null>(null);
  const [handsFree, setHandsFree] = useState(true);
  const [bargeIn, setBargeIn] = useState(false);
  const [phoneEffect, setPhoneEffect] = useState(true);
  const [showLive, setShowLive] = useState(false);
  const engine = useRef<CallEngine | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<VoiceCfg>("/api/voice/health").then((c) => {
      setCfg(c);
      setHandsFree(c.settings.hands_free);
      if (c.service.ok) fetch("/api/voice/warmup", { method: "POST" }).catch(() => {});
    });
    return () => engine.current?.destroy();
  }, []);

  useEffect(() => {
    if (phase === "idle" || phase === "ended" || phase === "connecting" || phase === "ringing") return;
    const id = setInterval(() => setElapsed(engine.current?.elapsed() ?? 0), 250);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [turns]);

  // Pulsar para hablar con la barra espaciadora
  useEffect(() => {
    if (handsFree) return;
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        engine.current?.pttDown();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        engine.current?.pttUp();
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [handsFree]);

  async function dial() {
    setError("");
    const voiceOk = cfg?.service.ok ?? false;
    const pref = cfg?.settings.stt_engine;
    const stt = pref === "browser" || !voiceOk ? "browser" : pref === "whisper" ? "whisper" : "hybrid";
    const tts = cfg?.settings.tts_engine === "browser" || !voiceOk ? "browser" : "server";
    if (!voiceOk && cfg?.settings.stt_engine !== "browser") {
      setError("El servicio de voz local no está corriendo: uso la voz y el reconocimiento del navegador (funciona mejor en Chrome).");
    }
    const e = new CallEngine({
      callId,
      personaId: persona.id,
      gender: persona.gender,
      patienceSec: persona.patienceSeconds ?? 30,
      stt,
      tts,
      silenceMs: cfg?.settings.silence_ms ?? 1100,
      handsFree,
      bargeIn,
      phoneEffect,
      backchannel: (cfg?.settings.backchannel ?? true) && tts === "server",
      onPhase: setPhase,
      onLevel: setLevel,
      onTurn: (role, text, partial) =>
        setTurns((prev) => {
          const last = prev[prev.length - 1];
          // los fragmentos del cliente van reemplazando la misma burbuja hasta que termina
          if (role === "prospect" && last?.role === "prospect" && last.partial) return [...prev.slice(0, -1), { role, text, partial: !!partial }];
          return [...prev, { role, text, partial: !!partial }];
        }),
      onError: (m) => setError(m),
      onEnded: () => onEnded(),
    });
    engine.current = e;
    try {
      await e.dial();
    } catch (err) {
      setError(err instanceof Error && err.name === "NotAllowedError" ? "Necesito permiso para usar el micrófono." : err instanceof Error ? err.message : "Error");
      setPhase("idle");
    }
  }

  const live = phase !== "idle" && phase !== "ended";
  const speakingProspect = phase === "prospect";
  const listening = phase === "listening" || phase === "hunter";

  if (!live && phase !== "ended") {
    return (
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tu preparación (2 minutos)</div>
            <DifficultyBadge d={persona.difficulty} />
          </div>
          <h2 className="mt-2 text-2xl font-bold text-navy">{persona.store.name}</h2>
          <p className="text-sm text-slate-600">
            {persona.store.rubro} · {persona.store.platform} · {persona.store.city}
          </p>
          <p className="mt-3 text-sm">
            Vas a llamar a <b>{persona.name}</b> ({persona.role}).
          </p>
          <div className="mt-4 rounded-xl bg-slate-50 p-4">
            <div className="label">Lo que viste en la tienda</div>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700 list-disc pl-5">
              {persona.brief.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Antes de marcar, elige tu <b>gancho</b> y el dolor que vas a nombrar primero. Recuerda: el objetivo es la reunión, no la venta.
          </p>
        </div>

        <div className="space-y-4">
          {assignment && (
            <div className="card p-5 border-star/30">
              <div className="label">Tarea: {assignment.title}</div>
              <div className="mt-1 flex flex-wrap gap-2">
                {assignment.focus_name && <Badge tone="blue">{assignment.focus_name}</Badge>}
                {assignment.strictness_name && <Badge tone="navy">Evaluador: {assignment.strictness_name}</Badge>}
              </div>
              {assignment.instructions && <p className="mt-3 text-sm text-slate-700 whitespace-pre-line">{assignment.instructions}</p>}
              {assignment.custom_criterion && (
                <p className="mt-2 text-sm">
                  <b>Criterio extra:</b> {assignment.custom_criterion}
                </p>
              )}
              {assignment.personal_note && (
                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  <b>Tu foco personal:</b> {assignment.personal_note}
                </div>
              )}
            </div>
          )}
          <div className="card p-5 space-y-3">
            <div className="label">Cómo vas a hablar</div>
            <label className="flex items-start gap-3 text-sm">
              <input type="radio" checked={handsFree} onChange={() => setHandsFree(true)} className="mt-1" />
              <span>
                <b>Manos libres</b> (recomendado): hablas normal; cuando te quedas en silencio un segundo, el cliente responde.
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="radio" checked={!handsFree} onChange={() => setHandsFree(false)} className="mt-1" />
              <span>
                <b>Pulsar para hablar</b>: mantén apretada la barra espaciadora (o el botón) mientras hablas.
              </span>
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={bargeIn} onChange={(e) => setBargeIn(e.target.checked)} />
              Uso audífonos: déjame interrumpir al cliente mientras habla
            </label>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={phoneEffect} onChange={(e) => setPhoneEffect(e.target.checked)} />
              Sonido de línea telefónica
            </label>
            {cfg && !cfg.service.ok && (
              <p className="text-xs text-amber-700">Servicio de voz local apagado: se usará la voz del navegador (mejor en Chrome).</p>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button className="btn-primary w-full py-3 text-base" onClick={dial} disabled={!cfg}>
              📞 Marcar
            </button>
            <p className="text-xs text-slate-500">Un llamado ideal dura ~2 minutos. Si el cliente habla más de la cuenta, condúcelo; si tú hablas de más, te va a cortar.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <div className="card flex flex-col items-center p-8 text-center bg-navy text-white border-navy">
        <div className="text-sm text-slate-300">{persona.store.name}</div>
        <div className="mt-1 text-2xl font-bold">{persona.name}</div>
        <div className="mt-1 font-mono text-4xl tabular-nums">{phase === "ringing" || phase === "connecting" ? "--:--" : clock(elapsed)}</div>

        <div className="relative my-10 grid h-36 w-36 place-items-center">
          <div
            className={`relative grid h-32 w-32 place-items-center rounded-full text-5xl ${
              speakingProspect ? "bg-maxblue text-maxblue pulse-ring" : phase === "hunter" ? "bg-emerald-500 text-emerald-500" : "bg-white/10 text-white/10"
            }`}
          >
            <span className="text-white">{persona.gender === "female" ? "👩" : "👨"}</span>
          </div>
        </div>

        <div className="h-6 text-sm font-semibold">
          {phase === "thinking" ? <span className="text-slate-300 animate-pulse">…</span> : PHASE_LABEL[phase]}
        </div>

        <div className="mt-4 flex h-8 w-56 items-end gap-1" aria-hidden>
          {Array.from({ length: 16 }).map((_, i) => {
            const on = listening && level * 400 > i * 1.5;
            return <div key={i} className={`flex-1 rounded-sm ${on ? "bg-emerald-400" : "bg-white/15"}`} style={{ height: `${20 + i * 5}%` }} />;
          })}
        </div>

        {!handsFree && live && (
          <button
            className={`mt-6 h-20 w-full max-w-xs select-none rounded-2xl text-lg font-bold ${phase === "hunter" ? "bg-emerald-500" : "bg-white/15 hover:bg-white/25"}`}
            onPointerDown={() => engine.current?.pttDown()}
            onPointerUp={() => engine.current?.pttUp()}
            onPointerLeave={() => engine.current?.pttUp()}
          >
            {phase === "hunter" ? "Suelta para enviar" : "Mantén para hablar (espacio)"}
          </button>
        )}

        <button className="btn-danger mt-8 h-14 w-14 rounded-full p-0 text-2xl" title="Colgar" onClick={() => engine.current?.hangup()} disabled={phase === "ended"}>
          ✆
        </button>
        <div className="mt-2 text-xs text-slate-400">Colgar</div>
        {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
      </div>

      <div className="card flex flex-col p-5">
        <div className="flex items-center justify-between">
          <div className="label">Transcripción en vivo</div>
          <label className="flex items-center gap-2 text-xs text-slate-500">
            <input type="checkbox" checked={showLive} onChange={(e) => setShowLive(e.target.checked)} /> Mostrar
          </label>
        </div>
        {showLive ? (
          <div ref={logRef} className="mt-3 flex-1 space-y-2 overflow-y-auto max-h-[480px] pr-1">
            {turns.map((t, i) => (
              <div key={i} className={`flex ${t.role === "hunter" ? "justify-end" : t.role === "event" ? "justify-center" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                    t.role === "hunter" ? "bg-star text-white" : t.role === "event" ? "bg-transparent text-xs text-slate-400 italic" : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {t.text}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 flex-1 rounded-xl bg-slate-50 p-6 text-sm text-slate-500">
            <p>Como en un llamado real: sin texto, solo voz. Concéntrate en escuchar.</p>
            <p className="mt-3">Si necesitas, activa “Mostrar” para ver lo que se está transcribiendo.</p>
            <div className="mt-6 space-y-1 text-xs">
              <div className="font-semibold text-slate-600">Recuerda las 4 piezas:</div>
              <div>1. Quién soy y permiso</div>
              <div>2. Gancho de su tienda</div>
              <div>3. Los tres dolores (en tercera persona)</div>
              <div>4. “¿Te pasa alguna de esas?” … y silencio</div>
              <div className="pt-2">Cierre: dos horarios concretos.</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
