"use client";
import Link from "next/link";
import { DIFF_LABEL, OUTCOME_LABEL, STATUS_LABEL } from "@/lib/client";

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" | "navy" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-800",
    red: "bg-red-100 text-red-700",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
    navy: "bg-navy text-white",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function DifficultyBadge({ d }: { d?: string }) {
  if (!d) return null;
  const tone = d === "facil" ? "green" : d === "medio" ? "amber" : "red";
  return <Badge tone={tone}>{DIFF_LABEL[d] ?? d}</Badge>;
}

export function StatusBadge({ s }: { s: string }) {
  const tone = s === "hecha" ? "green" : s === "no_cumplida" ? "red" : s === "en_curso" ? "blue" : "slate";
  return <Badge tone={tone}>{s === "hecha" ? "✓ " : s === "no_cumplida" ? "✗ " : ""}{STATUS_LABEL[s] ?? s}</Badge>;
}

export function OutcomeBadge({ o }: { o?: string | null }) {
  if (!o) return null;
  const good = ["reunion_agendada", "descalificado_correcto"].includes(o);
  const mid = ["reunion_tentativa", "seguimiento_acordado", "contacto_decisor"].includes(o);
  return <Badge tone={good ? "green" : mid ? "blue" : "slate"}>{OUTCOME_LABEL[o] ?? o}</Badge>;
}

export function scoreColor(score: number | null | undefined) {
  if (score == null) return "text-slate-400";
  if (score >= 80) return "text-emerald-600";
  if (score >= 60) return "text-amber-600";
  return "text-red-600";
}

export function Score({ score, size = "md" }: { score: number | null | undefined; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "text-5xl" : size === "sm" ? "text-base" : "text-2xl";
  return <span className={`font-bold tabular-nums ${cls} ${scoreColor(score)}`}>{score ?? "—"}</span>;
}

export function ScoreRing({ score, size = 120 }: { score: number; size?: number }) {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  const color = score >= 80 ? "#059669" : score >= 60 ? "#d97706" : "#dc2626";
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Puntaje ${score} de 100`}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#e2e8f0" strokeWidth="10" fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={color}
        strokeWidth="10"
        fill="none"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - score / 100)}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size / 3.2} fontWeight="700" fill="#0b1f44">
        {score}
      </text>
    </svg>
  );
}

export function Progress({ value, max, done }: { value: number; max: number; done?: boolean }) {
  const pct = Math.min(100, Math.round((value / Math.max(1, max)) * 100));
  return (
    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
      <div className={`h-full rounded-full ${done ? "bg-emerald-500" : "bg-star"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Bar10({ value }: { value: number }) {
  const color = value >= 8 ? "bg-emerald-500" : value >= 6 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${value * 10}%` }} />
      </div>
      <span className="text-sm font-semibold tabular-nums w-8">{value}/10</span>
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-navy tabular-nums">{value}</div>
      {hint && <div className="text-xs text-slate-500 mt-0.5">{hint}</div>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-slate-500">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-star" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</div>;
}

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-navy">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function CallRowLink({ c, showName }: { c: { id: number; name?: string; persona_name?: string; store_name?: string; difficulty?: string; created_at: number; duration_sec: number | null; status: string; evaluation: { score: number; outcome: string; passed: number } | null }; showName?: boolean }) {
  return (
    <Link href={`/llamada/${c.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 border-b border-slate-100 last:border-0">
      <div className="w-12 text-center">
        <Score score={c.evaluation?.score} size="sm" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-semibold text-navy truncate">
          {showName && c.name ? `${c.name} → ` : ""}
          {c.persona_name} <span className="font-normal text-slate-500">· {c.store_name}</span>
        </div>
        <div className="text-xs text-slate-500">
          {new Date(c.created_at).toLocaleString("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} ·{" "}
          {c.duration_sec ? `${Math.floor(c.duration_sec / 60)}:${String(Math.round(c.duration_sec % 60)).padStart(2, "0")}` : "—"}
        </div>
      </div>
      <div className="hidden sm:flex items-center gap-2">
        <DifficultyBadge d={c.difficulty} />
        {c.evaluation ? <OutcomeBadge o={c.evaluation.outcome} /> : <Badge>{c.status === "evaluating" ? "Evaluando…" : c.status === "eval_error" ? "Error al evaluar" : c.status === "ended" ? "Sin evaluar" : c.status}</Badge>}
      </div>
    </Link>
  );
}
