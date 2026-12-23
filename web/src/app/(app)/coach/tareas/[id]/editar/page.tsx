"use client";
import { use, useEffect, useState } from "react";
import AssignmentForm, { type AssignmentValue } from "@/components/AssignmentForm";
import { PageTitle, Spinner } from "@/components/ui";
import { api } from "@/lib/client";

export default function EditAssignment({ params }: PageProps<"/coach/tareas/[id]/editar">) {
  const { id } = use(params);
  const [v, setV] = useState<AssignmentValue | null>(null);
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    api<{ assignment: any }>(`/api/assignments/${id}`).then(({ assignment: a }) =>
      setV({
        title: a.title,
        instructions: a.instructions,
        start_date: a.start_date,
        due_date: a.due_date,
        target_calls: a.target_calls,
        min_score: a.min_score,
        count_rule: a.count_rule,
        strictness: a.strictness,
        focus_preset: a.focus_preset,
        weights: a.weights,
        custom_criterion: a.custom_criterion,
        persona_ids: a.persona_ids,
        difficulties: a.difficulties,
        members: a.members.map((m: { user_id: number; personal_note: string }) => ({ user_id: m.user_id, personal_note: m.personal_note })),
      }),
    );
  }, [id]);
  if (!v) return <Spinner />;
  return (
    <div>
      <PageTitle title="Editar tarea" />
      <AssignmentForm initial={v} id={Number(id)} />
    </div>
  );
}
