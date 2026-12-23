"use client";
import AssignmentForm, { EMPTY_ASSIGNMENT } from "@/components/AssignmentForm";
import { PageTitle } from "@/components/ui";

export default function NewAssignment() {
  return (
    <div>
      <PageTitle title="Nueva tarea" subtitle="Define qué practican, con qué exigencia, cuántos llamados y para quién." />
      <AssignmentForm initial={EMPTY_ASSIGNMENT} />
    </div>
  );
}
