"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import CallScreen, { type CallPersona, type CallAssignment } from "@/components/call/CallScreen";
import CallResults from "@/components/call/CallResults";
import { Spinner, Empty } from "@/components/ui";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Data = any;

export default function CallPage({ params }: PageProps<"/llamada/[id]">) {
  const { id } = use(params);
  const callId = Number(id);
  const { me } = useMe();
  const router = useRouter();
  const [data, setData] = useState<Data>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api<Data>(`/api/calls/${callId}`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [callId]);

  useEffect(load, [load]);

  // Mientras evalúa, consulta cada 2,5 s
  useEffect(() => {
    if (!data || !["evaluating", "ended"].includes(data.call.status) || (data.call.status === "ended" && data.evaluation)) return;
    if (data.call.status === "ended") return;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [data, load]);

  async function repeat(sameAssignment: boolean) {
    const r = await api<{ id: number }>("/api/calls", {
      body: { personaId: data.persona.id, assignmentId: sameAssignment ? data.assignment?.id : undefined },
    });
    router.push(`/llamada/${r.id}`);
  }

  if (error) return <Empty>{error}</Empty>;
  if (!data) return <Spinner label="Cargando llamado…" />;
  const status: string = data.call.status;

  if (status === "ready" || status === "live") {
    if (data.call.user_id !== me.id) return <Empty>Este llamado aún no se ha hecho.</Empty>;
    if (status === "live")
      return (
        <Empty>
          Este llamado quedó a medias (se cerró la página).{" "}
          <button className="text-star underline" onClick={() => api(`/api/calls/${callId}/end`, { body: { reason: "hunter_hangup" } }).then(load)}>
            Terminar y evaluar
          </button>
        </Empty>
      );
    return (
      <CallScreen
        callId={callId}
        persona={data.persona as CallPersona}
        assignment={data.assignment as CallAssignment | null}
        onEnded={() => setTimeout(load, 300)}
      />
    );
  }

  if (status === "evaluating" || (status === "evaluated" && !data.evaluation))
    return (
      <div className="card flex flex-col items-center gap-4 p-12 text-center">
        <Spinner />
        <h2 className="text-xl font-bold text-navy">Evaluando tu llamado…</h2>
        <p className="max-w-md text-sm text-slate-500">
          Un evaluador independiente (otro agente, que no participó en la conversación) está revisando la transcripción contra la guía y los criterios de tu tarea. Toma
          entre 30 segundos y 2 minutos.
        </p>
      </div>
    );

  if (status === "eval_error")
    return (
      <Empty>
        No se pudo evaluar este llamado.{" "}
        <button className="text-star underline" onClick={() => api(`/api/calls/${callId}/evaluate`, { method: "POST" }).then(load)}>
          Reintentar
        </button>
      </Empty>
    );

  if (status === "ended")
    return (
      <Empty>
        El llamado terminó sin conversación suficiente para evaluar.{" "}
        <button className="text-star underline" onClick={() => repeat(true)}>
          Intentar de nuevo
        </button>
      </Empty>
    );

  return (
    <CallResults
      callId={callId}
      me={me}
      call={data.call}
      persona={data.persona}
      assignment={data.assignment}
      evaluation={data.evaluation}
      comments={data.comments}
      onReload={load}
      onRepeat={repeat}
    />
  );
}
