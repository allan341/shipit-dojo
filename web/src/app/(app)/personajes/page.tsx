"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, DIFF_LABEL } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import { Badge, DifficultyBadge, PageTitle, Spinner, scoreColor } from "@/components/ui";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P = any;

export default function Personas() {
  const { me } = useMe();
  const router = useRouter();
  const [list, setList] = useState<P[] | null>(null);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    api<{ personas: P[] }>("/api/personas").then((r) => setList(r.personas));
  }, []);

  async function call(personaId: string | null) {
    setBusy(personaId ?? "random");
    const body: { personaId?: string } = {};
    if (personaId) body.personaId = personaId;
    const r = await api<{ id: number }>("/api/calls", { body });
    router.push(`/llamada/${r.id}`);
  }

  if (!list) return <Spinner />;
  const shown = list.filter((p) => !filter || p.difficulty === filter);
  return (
    <div>
      <PageTitle
        title={me.role === "coach" ? "Personajes" : "Práctica libre"}
        subtitle={
          me.role === "coach"
            ? "Clientes simulados basados en casos reales (HubSpot y bajas de clientes). Abre uno para ver lo que el hunter no ve."
            : "Elige un cliente o deja que te toque uno al azar. La práctica libre no cuenta para tus tareas."
        }
        actions={
          <button className="btn-primary" onClick={() => call(null)} disabled={!!busy}>
            🎲 Cliente al azar
          </button>
        }
      />
      <div className="mb-4 flex gap-2">
        {["", "facil", "medio", "dificil"].map((d) => (
          <button key={d} onClick={() => setFilter(d)} className={`rounded-full px-3 py-1 text-sm ${filter === d ? "bg-navy text-white" : "bg-white border border-slate-200"}`}>
            {d ? DIFF_LABEL[d] : "Todos"}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => (
          <div key={p.id} className="card flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-navy">{p.store.name}</div>
                <div className="text-xs text-slate-500">{p.store.rubro} · {p.store.city}</div>
              </div>
              <DifficultyBadge d={p.difficulty} />
            </div>
            <div className="mt-2 text-sm">
              {p.name} · <span className="text-slate-500">{p.role}</span>
            </div>
            <ul className="mt-2 flex-1 list-disc space-y-1 pl-5 text-xs text-slate-600">
              {p.brief.slice(0, 3).map((b: string) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
            {me.role === "coach" && p.trains && <div className="mt-2 text-xs"><b>Entrena:</b> {Array.isArray(p.trains) ? p.trains.join(" · ") : p.trains}</div>}
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {p.calls ? <>{p.calls} llamados · prom. <span className={`font-semibold ${scoreColor(p.avgScore)}`}>{p.avgScore ?? "—"}</span></> : "Sin llamados"}
              </span>
              <span className="flex gap-2">
                {me.role === "coach" && (
                  <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setOpen(open === p.id ? null : p.id)}>
                    {open === p.id ? "Cerrar" : "Ficha"}
                  </button>
                )}
                <button className="btn-primary px-3 py-1 text-xs" onClick={() => call(p.id)} disabled={!!busy}>
                  Llamar
                </button>
              </span>
            </div>
            {open === p.id && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-700">
                <p><b>Basado en:</b> {p.realBasis}</p>
                <p><b>Personalidad:</b> {p.personality}</p>
                <p><b>Dolor visible:</b> {p.pains.surface}</p>
                <p><b>Dolor escondido:</b> {p.pains.hidden}</p>
                <div>
                  <b>Objeciones:</b>
                  <ul className="list-disc pl-4">
                    {p.objections.map((o: { says: string; resolvesIf: string }) => (
                      <li key={o.says}>“{o.says}” → se destraba si {o.resolvesIf}</li>
                    ))}
                  </ul>
                </div>
                <p><b>Acepta reunión si:</b> {p.acceptsMeetingIf}</p>
                <p><b>Corta si:</b> {p.hangsUpIf}</p>
                <p><b>Buen resultado:</b> {p.idealOutcome}</p>
                <p><Badge>Paciencia: {p.patienceSeconds} s</Badge></p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
