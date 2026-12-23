"use client";
import { use, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { CallRowLink, Empty, PageTitle, Spinner, Stat } from "@/components/ui";
import { ScoreChart } from "@/components/ScoreChart";

export default function HunterDetail({ params }: PageProps<"/coach/hunter/[id]">) {
  const { id } = use(params);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [calls, setCalls] = useState<any[] | null>(null);
  const [name, setName] = useState("");
  useEffect(() => {
    api(`/api/dashboard?userId=${id}`).then(setD);
    api<{ calls: { name: string }[] }>(`/api/calls?userId=${id}&limit=100`).then((r) => {
      setCalls(r.calls);
      if (r.calls[0]) setName(r.calls[0].name);
    });
    api<{ users: { id: number; name: string }[] }>("/api/users").then((r) => setName(r.users.find((u) => u.id === Number(id))?.name ?? ""));
  }, [id]);
  if (!d || !calls) return <Spinner />;
  return (
    <div>
      <PageTitle title={name || "Hunter"} subtitle="Últimos 30 días" />
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Llamados 7 días" value={d.week.calls} />
        <Stat label="Promedio 7 días" value={d.week.avg ?? "—"} />
        <Stat label="Llamados 30 días" value={d.month.calls} />
        <Stat label="Reuniones 30 días" value={d.month.meetings} />
      </div>
      {d.timeline.length > 1 && (
        <div className="card mb-8 p-5">
          <h2 className="font-bold text-navy">Evolución</h2>
          <ScoreChart points={d.timeline} />
        </div>
      )}
      {d.criteria.length > 0 && (
        <div className="card mb-8 p-5">
          <h2 className="font-bold text-navy">Por criterio (de más flojo a mejor)</h2>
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
      <h2 className="mb-3 text-lg font-bold text-navy">Llamados</h2>
      {calls.length === 0 ? <Empty>No ha hecho llamados.</Empty> : <div className="card">{calls.map((c) => <CallRowLink key={c.id} c={c} />)}</div>}
    </div>
  );
}
