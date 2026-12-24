"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import { Badge, PageTitle, Spinner } from "@/components/ui";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type S = any;

const EFFORTS = [
  ["low", "Bajo (más rápido)"],
  ["medium", "Medio"],
  ["high", "Alto (recomendado)"],
  ["xhigh", "Muy alto"],
  ["max", "Máximo (lento)"],
];

export default function Settings() {
  const { me } = useMe();
  const [s, setS] = useState<S>(null);
  const [saved, setSaved] = useState(false);
  const load = () => api("/api/settings").then(setS);
  useEffect(() => {
    load();
  }, []);
  if (!s) return <Spinner />;
  const coach = me.role === "coach";

  async function save(patch: object) {
    await api("/api/settings", { method: "PATCH", body: patch });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    load();
  }

  async function testVoice() {
    const r = await fetch("/api/voice/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Aló, sí, con ella. ¿Quién habla?", personaId: "daniela-brote" }),
    });
    if (!r.ok) return alert((await r.json()).error);
    new Audio(URL.createObjectURL(await r.blob())).play();
  }

  return (
    <div className="max-w-3xl">
      <PageTitle title="Ajustes" subtitle={saved ? "Guardado ✓" : "Motor de inteligencia artificial y de voz."} />
      <section className="card mb-6 p-5 space-y-3">
        <h2 className="font-bold text-navy">Inteligencia artificial</h2>
        <div className="flex items-center gap-2 text-sm">
          Estado:{" "}
          {s.mode === "anthropic" ? <Badge tone="green">Conectado a {s.model}</Badge> : <Badge tone="amber">Modo demo (sin API key)</Badge>}
        </div>
        {s.mode !== "anthropic" && <p className="text-sm text-slate-600">Para activar Claude, sigue los pasos del README (sección “API key”) y reinicia la app.</p>}
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label">Esfuerzo del cliente simulado</label>
            <select className="input" disabled={!coach} value={s.persona_effort} onChange={(e) => save({ persona_effort: e.target.value })}>
              {EFFORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">Más alto = más realista y coherente, pero tarda más en responder. Si sientes que demora mucho, prueba “Medio”.</p>
          </div>
          <div>
            <label className="label">Esfuerzo del evaluador</label>
            <select className="input" disabled={!coach} value={s.evaluator_effort} onChange={(e) => save({ evaluator_effort: e.target.value })}>
              {EFFORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">La evaluación no es en vivo, así que conviene dejarlo alto.</p>
          </div>
        </div>
      </section>
      <section className="card p-5 space-y-3">
        <h2 className="font-bold text-navy">Voz</h2>
        <div className="flex items-center gap-2 text-sm">
          Servicio de voz local:{" "}
          {s.voice_service.ok ? <Badge tone="green">Encendido ({(s.voice_service.tts_engines ?? []).join(", ")})</Badge> : <Badge tone="red">Apagado</Badge>}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label">Voz del cliente</label>
            <select className="input" disabled={!coach} value={s.voice.tts_engine} onChange={(e) => save({ tts_engine: e.target.value })}>
              <option value="kokoro">Kokoro (local, más natural)</option>
              <option value="macos">Voces de macOS (local, español latino)</option>
              <option value="omnivoice">OmniVoice (experimental, requiere instalación)</option>
              <option value="browser">Voz del navegador</option>
            </select>
          </div>
          <div>
            <label className="label">Reconocimiento de tu voz</label>
            <select className="input" disabled={!coach} value={s.voice.stt_engine} onChange={(e) => save({ stt_engine: e.target.value })}>
              <option value="hybrid">Rápido: Chrome para conversar + Whisper para evaluar (recomendado)</option>
              <option value="whisper">Solo Whisper (local, más lento)</option>
              <option value="browser">Solo navegador (más rápido, sin audio ni Whisper)</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">
              En “Rápido”, Chrome transcribe mientras hablas para que el cliente conteste antes; por eso tu voz pasa por el servicio de Google. La evaluación usa la transcripción de Whisper, que queda solo en este computador.
            </p>
          </div>
          <div>
            <label className="label">Silencio para cerrar tu turno</label>
            <select className="input" disabled={!coach} value={s.voice.silence_ms} onChange={(e) => save({ silence_ms: Number(e.target.value) })}>
              {[700, 800, 900, 1000, 1100, 1300, 1600, 2000].map((v) => <option key={v} value={v}>{(v / 1000).toLocaleString("es-CL")} s</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">Cuánto silencio espera el cliente antes de contestarte. Más largo = menos interrupciones, más lento.</p>
          </div>
          <div>
            <label className="label">Clientes que hablan rápido</label>
            <select className="input" disabled={!coach} value={s.voice.fast_talkers ?? "sometimes"} onChange={(e) => save({ fast_talkers: e.target.value })}>
              <option value="never">Nunca</option>
              <option value="sometimes">A veces (1 de cada 4 llamados)</option>
              <option value="always">Siempre</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">Algunos prospectos hablan acelerado y te ponen nervioso. El hunter no sabe de antemano cuándo le toca; se ve en los resultados.</p>
          </div>
          <div>
            <label className="label">Reacciones del cliente mientras hablas</label>
            <select className="input" disabled={!coach} value={s.voice.backchannel === false ? "0" : "1"} onChange={(e) => save({ backchannel: e.target.value === "1" })}>
              <option value="1">Sí: dice “ya”, “okey”, “ya veo” y “a ver…” como en una llamada real</option>
              <option value="0">No: escucha en silencio</option>
            </select>
            <p className="mt-1 text-xs text-slate-500">Hace la conversación más natural y tapa la espera mientras el cliente piensa. Funciona mejor con audífonos.</p>
          </div>
          <div>
            <label className="label">Modo por defecto</label>
            <select className="input" disabled={!coach} value={s.voice.hands_free ? "1" : "0"} onChange={(e) => save({ hands_free: e.target.value === "1" })}>
              <option value="1">Manos libres</option>
              <option value="0">Pulsar para hablar</option>
            </select>
          </div>
        </div>
        <button className="btn-ghost" onClick={testVoice}>▶ Probar voz</button>
      </section>
    </div>
  );
}
