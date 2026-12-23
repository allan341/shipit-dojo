"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, fdate } from "@/lib/client";
import { Empty, PageTitle, Progress, Spinner, Stat, StatusBadge, scoreColor } from "@/components/ui";
import { ScoreChart } from "@/components/ScoreChart";

interface Member {
  id: number;
  name: string;
  email: string;
  role: string;
  has_pin: number;
  week: { calls: number; avg: number | null; meetings: number };
  month: { calls: number; avg: number | null };
  last: number | null;
  assignments: { id: number; title: string; due_date: string; done: number; target: number; status: string; avgScore: number | null }[];
  weakest: { id: string; name: string; avg: number }[];
}

export default function CoachHome() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    api("/api/dashboard").then(setD);
  }, []);
  if (!d) return <Spinner label="Cargando equipo…" />;
  const team: Member[] = d.team.filter((m: Member) => m.role === "hunter" || m.assignments.length || m.month.calls);

  return (
    <div>
      <PageTitle
        title="Equipo"
        subtitle="Cómo va cada hunter esta semana."
        actions={
          <>
            <Link href="/coach/equipo" className="btn-ghost">+ Hunter</Link>
            <Link href="/coach/tareas/nueva" className="btn-primary">+ Nueva tarea</Link>
          </>
        }
      />
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Llamados (7 días)" value={d.week.calls} />
        <Stat label="Promedio equipo" value={d.week.avg ?? "—"} />
        <Stat label="Reuniones logradas" value={d.week.meetings} hint="en simulación, 7 días" />
        <Stat label="Hunters activos" value={team.filter((m) => m.week.calls > 0).length + "/" + team.filter((m) => m.role === "hunter").length} />
      </div>

      {team.length === 0 ? (
        <Empty>
          Aún no hay hunters. <Link href="/coach/equipo" className="text-star underline">Agrega el primero</Link> y luego <Link href="/coach/tareas/nueva" className="text-star underline">crea una tarea</Link>.
        </Empty>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Hunter</th>
                <th className="px-4 py-3">Tareas</th>
                <th className="px-4 py-3 text-right">Llamados 7d</th>
                <th className="px-4 py-3 text-right">Prom. 7d</th>
                <th className="px-4 py-3 text-right">Reuniones</th>
                <th className="px-4 py-3">Lo más flojo</th>
                <th className="px-4 py-3">Último</th>
              </tr>
            </thead>
            <tbody>
              {team.map((m) => (
                <tr key={m.id} className="border-b border-slate-50 align-top hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link href={`/coach/hunter/${m.id}`} className="font-semibold text-navy hover:underline">{m.name}</Link>
                    {!m.has_pin && <div className="text-xs text-amber-600">No ha entrado aún</div>}
                  </td>
                  <td className="px-4 py-3 min-w-[220px]">
                    {m.assignments.length === 0 && <span className="text-slate-400">Sin tareas</span>}
                    {m.assignments.map((a) => (
                      <div key={a.id} className="mb-2">
                        <div className="flex items-center justify-between gap-2">
                          <Link href={`/coach/tareas/${a.id}`} className="truncate text-xs hover:underline">{a.title}</Link>
                          <StatusBadge s={a.status} />
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <Progress value={a.done} max={a.target} done={a.status === "hecha"} />
                          <span className="text-xs tabular-nums text-slate-500">{a.done}/{a.target}</span>
                        </div>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{m.week.calls}</td>
                  <td className={`px-4 py-3 text-right font-semibold tabular-nums ${scoreColor(m.week.avg)}`}>{m.week.avg ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{m.week.meetings}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{m.weakest.map((w) => `${w.name} (${w.avg})`).join(" · ") || "—"}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fdate(m.last)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {d.timeline.length > 1 && (
        <div className="mt-8 card p-5">
          <h2 className="font-bold text-navy">Puntajes de los últimos 30 días</h2>
          <ScoreChart points={d.timeline} byUser />
        </div>
      )}

      {d.criteria.length > 0 && (
        <div className="mt-8 card p-5">
          <h2 className="font-bold text-navy">Dónde está más flojo el equipo (30 días)</h2>
          <p className="text-xs text-slate-500">Promedio por criterio, de 0 a 10. Úsalo para decidir el foco de la próxima tarea.</p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {d.criteria.map((c: { id: string; name: string; avg: number; n: number }) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
                <span>{c.name} <span className="text-xs text-slate-400">({c.n})</span></span>
                <span className={`font-semibold ${c.avg >= 8 ? "text-emerald-600" : c.avg >= 6 ? "text-amber-600" : "text-red-600"}`}>{c.avg}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
