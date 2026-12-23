"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, fday } from "@/lib/client";
import { CRITERIA_BY_ID, FOCUS_PRESETS, strictnessOf } from "@/content/criteria";
import { Badge, CallRowLink, Empty, PageTitle, Progress, Spinner, StatusBadge, scoreColor } from "@/components/ui";

export default function AssignmentDetail({ params }: PageProps<"/coach/tareas/[id]">) {
  const { id } = use(params);
  const router = useRouter();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    api(`/api/assignments/${id}`).then(setD);
  }, [id]);
  if (!d) return <Spinner />;
  const a = d.assignment;

  async function archive() {
    await api(`/api/assignments/${id}`, { method: "PATCH", body: { archived: !a.archived } });
    router.push("/coach/tareas");
  }

  return (
    <div>
      <PageTitle
        title={a.title}
        subtitle={`${fday(a.start_date)} → ${fday(a.due_date)} · ${a.target_calls} llamados · mínimo ${a.min_score} pts${a.count_rule === "passed" ? " (solo cuentan aprobados)" : ""}`}
        actions={
          <>
            <button className="btn-ghost" onClick={archive}>{a.archived ? "Desarchivar" : "Archivar"}</button>
            <Link href={`/coach/tareas/${id}/editar`} className="btn-dark">Editar</Link>
          </>
        }
      />
      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone="blue">{FOCUS_PRESETS.find((f) => f.id === a.focus_preset)?.name ?? a.focus_preset}</Badge>
        <Badge tone="navy">Evaluador: {strictnessOf(a.strictness).name}</Badge>
        {Object.entries(a.weights as Record<string, number>)
          .sort((x, y) => y[1] - x[1])
          .map(([k, w]) => (
            <Badge key={k}>{CRITERIA_BY_ID[k]?.name ?? k} ×{w}</Badge>
          ))}
        {a.custom_criterion && <Badge tone="amber">Extra: {a.custom_criterion}</Badge>}
      </div>
      {a.instructions && <div className="card mb-6 p-4 text-sm whitespace-pre-line">{a.instructions}</div>}

      <div className="card mb-8 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Hunter</th>
              <th className="px-4 py-3">Progreso</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Promedio</th>
              <th className="px-4 py-3 text-right">Mejor</th>
              <th className="px-4 py-3 text-right">Foco personal OK</th>
            </tr>
          </thead>
          <tbody>
            {a.members.map((m: { user_id: number; name: string; personal_note: string; progress: { done: number; status: string; avgScore: number | null; bestScore: number | null; personalOkRate: number | null; attempted: number } }) => (
              <tr key={m.user_id} className="border-b border-slate-50 align-top">
                <td className="px-4 py-3">
                  <Link href={`/coach/hunter/${m.user_id}`} className="font-semibold text-navy hover:underline">{m.name}</Link>
                  {m.personal_note && <div className="mt-0.5 max-w-xs text-xs text-amber-700">Foco: {m.personal_note}</div>}
                </td>
                <td className="px-4 py-3 w-48">
                  <div className="flex items-center gap-2">
                    <Progress value={m.progress.done} max={a.target_calls} done={m.progress.status === "hecha"} />
                    <span className="text-xs tabular-nums">{m.progress.done}/{a.target_calls}</span>
                  </div>
                  <div className="text-xs text-slate-400">{m.progress.attempted} evaluados</div>
                </td>
                <td className="px-4 py-3"><StatusBadge s={m.progress.status} /></td>
                <td className={`px-4 py-3 text-right font-semibold ${scoreColor(m.progress.avgScore)}`}>{m.progress.avgScore ?? "—"}</td>
                <td className={`px-4 py-3 text-right ${scoreColor(m.progress.bestScore)}`}>{m.progress.bestScore ?? "—"}</td>
                <td className="px-4 py-3 text-right">{m.personal_note ? (m.progress.personalOkRate != null ? `${Math.round(m.progress.personalOkRate * 100)}%` : "—") : <span className="text-slate-300">n/a</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-3 text-lg font-bold text-navy">Llamados de esta tarea</h2>
      {d.calls.length === 0 ? <Empty>Aún nadie ha llamado.</Empty> : <div className="card">{d.calls.map((c: never) => <CallRowLink key={(c as { id: number }).id} c={c} showName />)}</div>}
    </div>
  );
}
