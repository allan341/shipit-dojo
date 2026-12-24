import "server-only";
import { APP_CHANGES } from "@/content/changelog";
import { all } from "./db";

export interface ChangeEntry {
  at: number;
  kind: "app" | "ajustes" | "usuarios" | "tareas";
  who: string;
  summary: string;
  detail: string;
}

export const KIND_LABEL: Record<ChangeEntry["kind"], string> = {
  app: "Actualización de la app",
  ajustes: "Ajustes",
  usuarios: "Usuarios",
  tareas: "Tareas",
};

/** Actualizaciones de la app + cambios hechos dentro de ella, del más nuevo al más antiguo. */
export function listChanges(): ChangeEntry[] {
  const app: ChangeEntry[] = APP_CHANGES.map((c, i) => ({
    // mediodía de Chile; el índice mantiene el orden dentro del mismo día
    at: new Date(`${c.date}T12:00:00-03:00`).getTime() + (APP_CHANGES.length - i),
    kind: "app",
    who: "Allan (desarrollo)",
    summary: c.summary,
    detail: c.detail ?? "",
  }));
  const inApp = all<ChangeEntry>("SELECT at, kind, who, summary, detail FROM change_log ORDER BY at DESC LIMIT 2000");
  return [...app, ...inApp].sort((a, b) => b.at - a.at);
}

export function changesAsText(list: ChangeEntry[]) {
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString("es-CL", { timeZone: "America/Santiago", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  return list
    .map((c) => `- ${fmt(c.at)} · ${KIND_LABEL[c.kind]} · ${c.who}: ${c.summary}${c.detail ? ` — ${c.detail}` : ""}`)
    .join("\n");
}
