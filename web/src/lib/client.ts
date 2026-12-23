"use client";

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(url, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && typeof window !== "undefined" && !location.pathname.startsWith("/login")) location.href = "/login";
    throw new Error((j as { error?: string }).error || `Error ${r.status}`);
  }
  return j as T;
}

export function clock(sec: number | null | undefined) {
  if (sec == null) return "—";
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function fdate(ms: number | null | undefined, withTime = true) {
  if (!ms) return "—";
  return new Date(ms).toLocaleString("es-CL", withTime ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" });
}

export function fday(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" });
}

export function isoToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const DIFF_LABEL: Record<string, string> = { facil: "Fácil", medio: "Medio", dificil: "Difícil" };
export const STATUS_LABEL: Record<string, string> = {
  hecha: "Hecha",
  en_curso: "En curso",
  no_cumplida: "No cumplida",
  no_iniciada: "Sin empezar",
};
export const OUTCOME_LABEL: Record<string, string> = {
  reunion_agendada: "Reunión agendada",
  reunion_tentativa: "Reunión tentativa",
  seguimiento_acordado: "Seguimiento con fecha",
  contacto_decisor: "Contacto del decisor",
  descalificado_correcto: "No calzaba (bien detectado)",
  sin_resultado: "Sin resultado",
  prospecto_colgo: "Le colgaron",
};

export interface Me {
  id: number;
  email: string;
  name: string;
  role: "coach" | "hunter";
}
