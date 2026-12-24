"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Badge, Empty, PageTitle, Spinner } from "@/components/ui";

interface Change {
  at: number;
  kind: "app" | "ajustes" | "usuarios" | "tareas";
  who: string;
  summary: string;
  detail: string;
}

const KINDS: { v: Change["kind"] | "all"; l: string }[] = [
  { v: "all", l: "Todo" },
  { v: "app", l: "Actualizaciones de la app" },
  { v: "ajustes", l: "Ajustes" },
  { v: "usuarios", l: "Usuarios" },
  { v: "tareas", l: "Tareas" },
];
const TONE: Record<Change["kind"], "navy" | "blue" | "green" | "amber"> = { app: "navy", ajustes: "blue", usuarios: "green", tareas: "amber" };
const LABEL: Record<Change["kind"], string> = { app: "App", ajustes: "Ajustes", usuarios: "Usuarios", tareas: "Tareas" };
const EXAMPLES = ["¿Cuándo se cambió la exigencia?", "¿Qué cambió esta semana?", "¿Quién agregó a los hunters?", "¿Qué mejoras tuvo la voz?"];

/** Muestra **negritas** de la respuesta sin interpretar HTML. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>))}
    </>
  );
}

function when(ms: number, app: boolean) {
  const d = new Date(ms);
  return app
    ? d.toLocaleDateString("es-CL", { timeZone: "America/Santiago", weekday: "short", day: "numeric", month: "short" })
    : d.toLocaleString("es-CL", { timeZone: "America/Santiago", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function Cambios() {
  const [list, setList] = useState<Change[] | null>(null);
  const [kind, setKind] = useState<Change["kind"] | "all">("all");
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ changes: Change[] }>("/api/changes").then((r) => setList(r.changes));
  }, []);

  const shown = useMemo(() => (list ?? []).filter((c) => kind === "all" || c.kind === kind), [list, kind]);

  async function ask(question: string) {
    if (!question.trim()) return;
    setQ(question);
    setAsking(true);
    setError("");
    setAnswer("");
    try {
      const r = await api<{ answer: string }>("/api/changes/ask", { body: { question } });
      setAnswer(r.answer);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setAsking(false);
    }
  }

  return (
    <div>
      <PageTitle title="Cambios" subtitle="Qué ha cambiado en el Dojo, cuándo y quién lo hizo: actualizaciones de la app y cambios de ajustes, usuarios y tareas." />

      <section className="card mb-6 p-5">
        <label className="label">Pregúntale al registro</label>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input className="input flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej: ¿cuándo se cambió la exigencia del evaluador?" maxLength={500} />
          <button className="btn-primary" disabled={asking || !q.trim()}>
            {asking ? "Pensando…" : "Preguntar"}
          </button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50" onClick={() => ask(x)}>
              {x}
            </button>
          ))}
        </div>
        {asking && (
          <div className="mt-4">
            <Spinner label="Revisando el registro…" />
          </div>
        )}
        {answer && <div className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-800"><Rich text={answer} /></div>}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </section>

      <div className="mb-4 flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k.v}
            onClick={() => setKind(k.v)}
            className={`rounded-full px-3 py-1 text-sm ${kind === k.v ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
          >
            {k.l}
          </button>
        ))}
      </div>

      {!list ? (
        <Spinner label="Cargando…" />
      ) : shown.length === 0 ? (
        <Empty>No hay cambios de este tipo todavía.</Empty>
      ) : (
        <ol className="card divide-y divide-slate-100">
          {shown.map((c, i) => (
            <li key={i} className="grid gap-1 p-4 md:grid-cols-[150px_1fr]">
              <div className="text-xs text-slate-500">
                <div>{when(c.at, c.kind === "app")}</div>
                <div className="mt-1">
                  <Badge tone={TONE[c.kind]}>{LABEL[c.kind]}</Badge>
                </div>
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900">{c.summary}</div>
                {c.detail && <div className="mt-0.5 text-sm text-slate-600">{c.detail}</div>}
                <div className="mt-1 text-xs text-slate-400">{c.who}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
