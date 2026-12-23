"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, fday } from "@/lib/client";
import { FOCUS_PRESETS, strictnessOf } from "@/content/criteria";
import { Badge, Empty, PageTitle, Spinner, StatusBadge } from "@/components/ui";

interface A {
  id: number;
  title: string;
  start_date: string;
  due_date: string;
  target_calls: number;
  strictness: number;
  focus_preset: string;
  members: { user_id: number; name: string; progress: { done: number; status: string } }[];
}

export default function Assignments() {
  const [archived, setArchived] = useState(false);
  const [list, setList] = useState<A[] | null>(null);
  useEffect(() => {
    setList(null);
    api<{ assignments: A[] }>(`/api/assignments${archived ? "?archived=1" : ""}`).then((r) => setList(r.assignments));
  }, [archived]);

  return (
    <div>
      <PageTitle
        title="Tareas"
        subtitle="Lo que cada hunter tiene que practicar, con su meta y plazo."
        actions={
          <>
            <button className="btn-ghost" onClick={() => setArchived((a) => !a)}>{archived ? "Ver activas" : "Ver archivadas"}</button>
            <Link href="/coach/tareas/nueva" className="btn-primary">+ Nueva tarea</Link>
          </>
        }
      />
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty>{archived ? "No hay tareas archivadas." : "No hay tareas. Crea la primera para la semana."}</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((a) => {
            const done = a.members.filter((m) => m.progress.status === "hecha").length;
            return (
              <Link key={a.id} href={`/coach/tareas/${a.id}`} className="card block p-5 hover:border-star">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-navy">{a.title}</h3>
                  <Badge tone={done === a.members.length && a.members.length ? "green" : "slate"}>{done}/{a.members.length} hechas</Badge>
                </div>
                <p className="text-xs text-slate-500">
                  {fday(a.start_date)} → {fday(a.due_date)} · {a.target_calls} llamados · {FOCUS_PRESETS.find((f) => f.id === a.focus_preset)?.name} · evaluador {strictnessOf(a.strictness).name}
                </p>
                <div className="mt-3 space-y-1">
                  {a.members.map((m) => (
                    <div key={m.user_id} className="flex items-center justify-between text-sm">
                      <span>{m.name}</span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs tabular-nums text-slate-500">{m.progress.done}/{a.target_calls}</span>
                        <StatusBadge s={m.progress.status} />
                      </span>
                    </div>
                  ))}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
