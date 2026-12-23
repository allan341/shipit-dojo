"use client";
// Gráfico simple de puntajes en el tiempo (SVG, sin librerías).
import Link from "next/link";

const COLORS = ["#2563eb", "#059669", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d", "#dc2626"];

export function ScoreChart({ points, byUser }: { points: { call_id: number; user_id: number; name: string; score: number; created_at: number; persona?: string }[]; byUser?: boolean }) {
  if (points.length < 2) return null;
  const W = 900, H = 220, P = 32;
  const t0 = Math.min(...points.map((p) => p.created_at));
  const t1 = Math.max(...points.map((p) => p.created_at));
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (s: number) => H - P - (s / 100) * (H - 2 * P);
  const users = [...new Map(points.map((p) => [p.user_id, p.name])).entries()];
  const color = (uid: number) => (byUser ? COLORS[users.findIndex(([id]) => id === uid) % COLORS.length] : COLORS[0]);
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Puntajes en el tiempo">
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={P} x2={W - P} y1={y(g)} y2={y(g)} stroke="#e2e8f0" strokeDasharray={g === 0 ? "" : "3 4"} />
            <text x={P - 6} y={y(g)} fontSize="10" textAnchor="end" dominantBaseline="central" fill="#94a3b8">{g}</text>
          </g>
        ))}
        {users.map(([uid]) => {
          const ps = points.filter((p) => p.user_id === uid);
          return (
            <g key={uid}>
              {ps.length > 1 && <polyline fill="none" stroke={color(uid)} strokeWidth="2" strokeOpacity="0.5" points={ps.map((p) => `${x(p.created_at)},${y(p.score)}`).join(" ")} />}
              {ps.map((p) => (
                <Link key={p.call_id} href={`/llamada/${p.call_id}`}>
                  <circle cx={x(p.created_at)} cy={y(p.score)} r="4.5" fill={color(uid)}>
                    <title>{`${p.name} · ${p.persona ?? ""} · ${p.score} pts`}</title>
                  </circle>
                </Link>
              ))}
            </g>
          );
        })}
      </svg>
      {byUser && users.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-4 text-xs">
          {users.map(([uid, name]) => (
            <span key={uid} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color(uid) }} />{name}</span>
          ))}
        </div>
      )}
    </div>
  );
}
