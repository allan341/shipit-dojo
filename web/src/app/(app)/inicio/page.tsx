"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fday } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import { Badge, CallRowLink, Empty, PageTitle, Progress, Spinner, Stat, StatusBadge } from "@/components/ui";

interface A {
  id: number;
  title: string;
  instructions: string;
  due_date: string;
  start_date: string;
  target_calls: number;
  min_score: number;
  count_rule: string;
  strictness: number;
  custom_criterion: string;
  personal_note: string;
  progress: { done: number; target: number; avgScore: number | null; status: string; attempted: number };
}

export default function HunterHome() {
  const { me } = useMe();
  const router = useRouter();
  const [assignments, setAssignments] = useState<A[] | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [dash, setDash] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [calls, setCalls] = useState<any[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    api<{ assignments: A[] }>("/api/assignments?mine=1").then((r) => setAssignments(r.assignments));
    api("/api/dashboard").then(setDash);
    api<{ calls: unknown[] }>("/api/calls?limit=8").then((r) => setCalls(r.calls));
  }, []);

  async function start(assignmentId: number) {
    setBusy(assignmentId);
    const r = await api<{ id: number }>("/api/calls", { body: { assignmentId } });
    router.push(`/llamada/${r.id}`);
  }

  return (
    <div>
      <PageTitle title={`Hola, ${me.name.split(" ")[0]} 👋`} subtitle="Tus tareas de la semana y cómo vas." />
      {dash && (
        <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
          <Stat label="Llamados esta semana" value={dash.week.calls} />
          <Stat label="Promedio semana" value={dash.week.avg ?? "—"} />
          <Stat label="Mejor puntaje" value={dash.week.best ?? "—"} />
          <Stat label="Reuniones logradas" value={dash.week.meetings} hint="en la semana" />
        </div>
      )}

      <h2 className="mb-3 text-lg font-bold text-navy">Tareas</h2>
      {!assignments ? (
        <Spinner />
      ) : assignments.length === 0 ? (
        <Empty>
          No tienes tareas asignadas. Puedes <Link className="text-star underline" href="/personajes">practicar libre</Link> mientras tanto.
        </Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignments.map((a) => (
            <div key={a.id} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-navy">{a.title}</h3>
                  <p className="text-xs text-slate-500">
                    {fday(a.start_date)} → {fday(a.due_date)} · mínimo {a.min_score} pts{a.count_rule === "passed" ? " (solo cuentan aprobados)" : ""}
                  </p>
                </div>
                <StatusBadge s={a.progress.status} />
              </div>
              <div className="mt-4 flex items-center gap-3">
                <Progress value={a.progress.done} max={a.target_calls} done={a.progress.status === "hecha"} />
                <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                  {a.progress.done}/{a.target_calls}
                </span>
              </div>
              {a.progress.avgScore != null && <p className="mt-1 text-xs text-slate-500">Promedio: {a.progress.avgScore} · {a.progress.attempted} llamados evaluados</p>}
              {a.instructions && <p className="mt-3 text-sm text-slate-700 whitespace-pre-line">{a.instructions}</p>}
              {a.custom_criterion && <p className="mt-2 text-sm"><b>Criterio extra:</b> {a.custom_criterion}</p>}
              {a.personal_note && (
                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                  <b>Tu foco:</b> {a.personal_note}
                </div>
              )}
              <div className="mt-4 flex items-center gap-2">
                <button className="btn-primary" onClick={() => start(a.id)} disabled={busy === a.id}>
                  📞 Siguiente llamado
                </button>
                <Badge>Te toca un cliente al azar</Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      {dash?.criteria?.length > 0 && (
        <div className="mt-8 card p-5">
          <h2 className="font-bold text-navy">Dónde mejorar (últimos 30 días)</h2>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {dash.criteria.slice(0, 6).map((c: { id: string; name: string; avg: number; n: number }) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span>{c.name}</span>
                <span className={`font-semibold ${c.avg >= 8 ? "text-emerald-600" : c.avg >= 6 ? "text-amber-600" : "text-red-600"}`}>{c.avg}/10</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-navy">Últimos llamados</h2>
          <Link href="/llamadas" className="text-sm text-star">Ver todos</Link>
        </div>
        {calls.length === 0 ? <Empty>Aún no haces llamados.</Empty> : <div className="card">{calls.map((c) => <CallRowLink key={c.id} c={c} />)}</div>}
      </div>
    </div>
  );
}
