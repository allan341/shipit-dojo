"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CRITERIA, FOCUS_PRESETS, STRICTNESS } from "@/content/criteria";
import { api, isoToday, DIFF_LABEL } from "@/lib/client";
import { DifficultyBadge, Spinner } from "./ui";

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
  active: number;
}
interface PersonaLite {
  id: string;
  name: string;
  difficulty: string;
  store: { name: string; rubro: string };
  trains?: string | string[];
}
export interface AssignmentValue {
  title: string;
  instructions: string;
  start_date: string;
  due_date: string;
  target_calls: number;
  min_score: number;
  count_rule: "all" | "passed";
  strictness: number;
  focus_preset: string;
  weights: Record<string, number>;
  custom_criterion: string;
  persona_ids: string[];
  difficulties: string[];
  members: { user_id: number; personal_note: string }[];
}

function nextSunday() {
  const d = new Date();
  const add = (7 - d.getDay()) % 7 || 7;
  return isoToday(add);
}

export const EMPTY_ASSIGNMENT: AssignmentValue = {
  title: "",
  instructions: "",
  start_date: isoToday(),
  due_date: nextSunday(),
  target_calls: 10,
  min_score: 70,
  count_rule: "all",
  strictness: 3,
  focus_preset: "general",
  weights: { ...FOCUS_PRESETS[0].weights },
  custom_criterion: "",
  persona_ids: [],
  difficulties: ["facil", "medio", "dificil"],
  members: [],
};

export default function AssignmentForm({ initial, id }: { initial: AssignmentValue; id?: number }) {
  const router = useRouter();
  const [v, setV] = useState<AssignmentValue>(initial);
  const [users, setUsers] = useState<User[] | null>(null);
  const [personas, setPersonas] = useState<PersonaLite[]>([]);
  const [showWeights, setShowWeights] = useState(false);
  const [showPersonas, setShowPersonas] = useState(initial.persona_ids.length > 0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ users: User[] }>("/api/users").then((r) => setUsers(r.users.filter((u) => u.active)));
    api<{ personas: PersonaLite[] }>("/api/personas").then((r) => setPersonas(r.personas));
  }, []);

  const set = <K extends keyof AssignmentValue>(k: K, val: AssignmentValue[K]) => setV((p) => ({ ...p, [k]: val }));
  const preset = FOCUS_PRESETS.find((f) => f.id === v.focus_preset);
  const totalWeight = useMemo(() => Object.values(v.weights).reduce((a, b) => a + b, 0) + (v.custom_criterion.trim() ? 2 : 0), [v.weights, v.custom_criterion]);
  const eligibleCount = personas.filter((p) => (v.persona_ids.length ? v.persona_ids.includes(p.id) : v.difficulties.includes(p.difficulty))).length;

  function pickPreset(pid: string) {
    const p = FOCUS_PRESETS.find((f) => f.id === pid)!;
    setV((prev) => ({ ...prev, focus_preset: pid, weights: { ...p.weights }, title: prev.title || p.name }));
  }

  function toggleMember(uid: number) {
    setV((p) => ({
      ...p,
      members: p.members.some((m) => m.user_id === uid) ? p.members.filter((m) => m.user_id !== uid) : [...p.members, { user_id: uid, personal_note: "" }],
    }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!v.members.length) return setError("Asigna la tarea a al menos un hunter.");
    if (!eligibleCount) return setError("Con estos filtros no queda ningún cliente para llamar.");
    setBusy(true);
    try {
      if (id) {
        await api(`/api/assignments/${id}`, { method: "PATCH", body: v });
        router.push(`/coach/tareas/${id}`);
      } else {
        const r = await api<{ id: number }>("/api/assignments", { body: v });
        router.push(`/coach/tareas/${r.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      {/* 1. Qué */}
      <section className="card p-6 space-y-4">
        <h2 className="font-bold text-navy">1. ¿Qué tienen que practicar?</h2>
        <div>
          <label className="label">Foco de la semana</label>
          <div className="grid gap-2 md:grid-cols-3">
            {FOCUS_PRESETS.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => pickPreset(f.id)}
                className={`rounded-xl border p-3 text-left text-sm transition ${v.focus_preset === f.id ? "border-star bg-blue-50 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-300"}`}
              >
                <div className="font-semibold text-navy">{f.name}</div>
                <div className="mt-1 text-xs text-slate-500">{f.description}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="label">Título</label>
            <input className="input" value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="Ej: Semana 1 · Apégate al guion" required />
          </div>
          <div>
            <label className="label">Criterio extra (opcional)</label>
            <input
              className="input"
              value={v.custom_criterion}
              onChange={(e) => set("custom_criterion", e.target.value)}
              placeholder="Ej: Menciona el same day antes del minuto 1"
            />
          </div>
        </div>
        <div>
          <label className="label">Instrucciones para el equipo</label>
          <textarea
            className="input min-h-[80px]"
            value={v.instructions}
            onChange={(e) => set("instructions", e.target.value)}
            placeholder="Lo que verán antes de cada llamado. Ej: Esta semana quiero las 4 piezas del comercial, palabra por palabra. Nada de improvisar."
          />
        </div>
        <div>
          <button type="button" className="text-sm text-star" onClick={() => setShowWeights((s) => !s)}>
            {showWeights ? "▾" : "▸"} Ajustar criterios y pesos ({Object.keys(v.weights).length} criterios{preset ? ` · base: ${preset.name}` : ""})
          </button>
          {showWeights && (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              {CRITERIA.map((c) => {
                const w = v.weights[c.id] ?? 0;
                return (
                  <div key={c.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${w ? "border-blue-200 bg-blue-50/40" : "border-slate-200"}`}>
                    <div className="flex-1">
                      <div className="text-sm font-medium">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.description}</div>
                    </div>
                    <select
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm"
                      value={w}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        setV((p) => {
                          const weights = { ...p.weights };
                          if (n) weights[c.id] = n;
                          else delete weights[c.id];
                          return { ...p, weights };
                        });
                      }}
                    >
                      <option value={0}>No evaluar</option>
                      <option value={0.5}>Poco (×0,5)</option>
                      <option value={1}>Normal (×1)</option>
                      <option value={1.5}>Importante (×1,5)</option>
                      <option value={2}>Muy importante (×2)</option>
                      <option value={3}>Clave (×3)</option>
                    </select>
                  </div>
                );
              })}
              <p className="text-xs text-slate-500 md:col-span-2">
                El puntaje final es el promedio ponderado (0–100). Peso total: {totalWeight}. El criterio extra pesa ×2.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 2. Evaluador */}
      <section className="card p-6 space-y-4">
        <h2 className="font-bold text-navy">2. ¿Qué tan exigente es el evaluador?</h2>
        <div className="grid gap-2 md:grid-cols-5">
          {STRICTNESS.map((s) => (
            <button
              type="button"
              key={s.level}
              onClick={() => set("strictness", s.level)}
              className={`rounded-xl border p-3 text-left text-sm ${v.strictness === s.level ? "border-navy bg-navy text-white" : "border-slate-200 hover:border-slate-300"}`}
            >
              <div className="font-semibold">
                {s.level}. {s.name}
              </div>
              <div className={`mt-1 text-xs ${v.strictness === s.level ? "text-slate-300" : "text-slate-500"}`}>{s.short}</div>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">
          Ojo: Claude tiende a ser blando. Desde “Exigente” hacia arriba, el evaluador no da puntaje sin una cita textual que lo respalde, y en “Implacable” cualquier error grave baja fuerte la nota.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="label">Puntaje mínimo para aprobar</label>
            <input type="number" min={0} max={100} className="input" value={v.min_score} onChange={(e) => set("min_score", Number(e.target.value))} />
          </div>
        </div>
      </section>

      {/* 3. Meta */}
      <section className="card p-6 space-y-4">
        <h2 className="font-bold text-navy">3. Meta y plazo</h2>
        <div className="grid gap-4 md:grid-cols-4">
          <div>
            <label className="label">Llamados</label>
            <input type="number" min={1} max={200} className="input" value={v.target_calls} onChange={(e) => set("target_calls", Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Desde</label>
            <input type="date" className="input" value={v.start_date} onChange={(e) => set("start_date", e.target.value)} />
          </div>
          <div>
            <label className="label">Hasta</label>
            <input type="date" className="input" value={v.due_date} onChange={(e) => set("due_date", e.target.value)} />
          </div>
          <div>
            <label className="label">¿Qué llamados cuentan?</label>
            <select className="input" value={v.count_rule} onChange={(e) => set("count_rule", e.target.value as "all" | "passed")}>
              <option value="all">Todos los terminados</option>
              <option value="passed">Solo los aprobados</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          La tarea queda <b>hecha</b> cuando el hunter completa {v.target_calls} llamados{v.count_rule === "passed" ? ` con ${v.min_score}+ puntos` : ""} antes del {v.due_date}. Si llega la fecha y no, queda <b>no cumplida</b>.
        </p>
      </section>

      {/* 4. Clientes */}
      <section className="card p-6 space-y-4">
        <h2 className="font-bold text-navy">4. ¿Con qué clientes?</h2>
        <div className="flex flex-wrap gap-3">
          {(["facil", "medio", "dificil"] as const).map((d) => (
            <label key={d} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={v.difficulties.includes(d)}
                onChange={(e) => set("difficulties", e.target.checked ? [...v.difficulties, d] : v.difficulties.filter((x) => x !== d))}
                disabled={v.persona_ids.length > 0}
              />
              {DIFF_LABEL[d]}
            </label>
          ))}
          <button type="button" className="text-sm text-star" onClick={() => setShowPersonas((s) => !s)}>
            {showPersonas ? "▾" : "▸"} Elegir clientes específicos
          </button>
        </div>
        {showPersonas && (
          <div className="grid gap-2 md:grid-cols-3">
            {personas.map((p) => (
              <label key={p.id} className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${v.persona_ids.includes(p.id) ? "border-star bg-blue-50" : "border-slate-200"}`}>
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={v.persona_ids.includes(p.id)}
                  onChange={(e) => set("persona_ids", e.target.checked ? [...v.persona_ids, p.id] : v.persona_ids.filter((x) => x !== p.id))}
                />
                <span className="flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <b>{p.name}</b> <DifficultyBadge d={p.difficulty} />
                  </span>
                  <span className="text-xs text-slate-500">{p.store.name} · {p.store.rubro}</span>
                  {p.trains && <span className="mt-1 block text-xs text-slate-600">Entrena: {Array.isArray(p.trains) ? p.trains.join(" · ") : p.trains}</span>}
                </span>
              </label>
            ))}
          </div>
        )}
        <p className="text-xs text-slate-500">
          {eligibleCount} clientes posibles. A cada llamado le toca uno al azar (primero los que menos ha llamado), con un ánimo distinto cada vez.
        </p>
      </section>

      {/* 5. Quiénes */}
      <section className="card p-6 space-y-4">
        <h2 className="font-bold text-navy">5. ¿A quién? (y un foco personal para cada uno)</h2>
        {!users ? (
          <Spinner />
        ) : (
          <div className="space-y-2">
            {users.map((u) => {
              const m = v.members.find((x) => x.user_id === u.id);
              return (
                <div key={u.id} className={`rounded-xl border p-3 ${m ? "border-star bg-blue-50/40" : "border-slate-200"}`}>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={!!m} onChange={() => toggleMember(u.id)} />
                    <b>{u.name}</b> <span className="text-slate-500">{u.email}</span>
                    {u.role === "coach" && <span className="text-xs text-slate-400">(coach)</span>}
                  </label>
                  {m && (
                    <input
                      className="input mt-2"
                      placeholder="Foco personal (opcional). Ej: Se pone nerviosa e inventa palabras: frases cortas, respira, cero muletillas."
                      value={m.personal_note}
                      onChange={(e) =>
                        setV((p) => ({ ...p, members: p.members.map((x) => (x.user_id === u.id ? { ...x, personal_note: e.target.value } : x)) }))
                      }
                    />
                  )}
                </div>
              );
            })}
            {users.length === 0 && <p className="text-sm text-slate-500">Primero agrega hunters en “Usuarios”.</p>}
          </div>
        )}
        <p className="text-xs text-slate-500">El evaluador revisa el foco personal en cada llamado: si no lo cumple, el llamado no se aprueba aunque tenga buen puntaje.</p>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary px-6 py-3" disabled={busy}>
          {id ? "Guardar cambios" : "Crear tarea"}
        </button>
        <button type="button" className="btn-ghost" onClick={() => router.back()}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
