import { requireUser } from "@/lib/auth";
import { route } from "@/lib/api";
import { all } from "@/lib/db";
import { CRITERIA_BY_ID } from "@/content/criteria";
import { getPersona } from "@/content/personas";
import { progressFor, type AssignmentRow } from "@/lib/calls";

interface EvRow {
  call_id: number;
  user_id: number;
  score: number;
  passed: number;
  outcome: string;
  result: string;
  created_at: number;
  persona_id: string;
  name: string;
}

function criteriaAverages(rows: EvRow[]) {
  const acc: Record<string, { sum: number; n: number }> = {};
  for (const r of rows) {
    const res = JSON.parse(r.result) as { criterios: { id: string; puntaje: number }[] };
    for (const c of res.criterios) {
      acc[c.id] ??= { sum: 0, n: 0 };
      acc[c.id].sum += c.puntaje;
      acc[c.id].n += 1;
    }
  }
  return Object.entries(acc)
    .map(([id, v]) => ({ id, name: CRITERIA_BY_ID[id]?.name ?? "Criterio de la semana", avg: Math.round((v.sum / v.n) * 10) / 10, n: v.n }))
    .sort((a, b) => a.avg - b.avg);
}

export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const target = user.role === "coach" && url.searchParams.get("userId") ? Number(url.searchParams.get("userId")) : null;
  const weekAgo = Date.now() - 7 * 86400000;
  const monthAgo = Date.now() - 30 * 86400000;

  const evs = all<EvRow>(
    `SELECT e.call_id, c.user_id, e.score, e.passed, e.outcome, e.result, c.created_at, c.persona_id, u.name
     FROM evaluations e JOIN calls c ON c.id = e.call_id JOIN users u ON u.id = c.user_id
     WHERE e.id IN (SELECT MAX(id) FROM evaluations GROUP BY call_id) AND c.created_at > ?
     ${user.role === "coach" ? (target ? "AND c.user_id = " + target : "") : "AND c.user_id = " + user.id}
     ORDER BY c.created_at ASC`,
    monthAgo,
  );

  const timeline = evs.map((e) => ({ call_id: e.call_id, user_id: e.user_id, name: e.name, score: e.score, created_at: e.created_at, persona: getPersona(e.persona_id)?.name, difficulty: getPersona(e.persona_id)?.difficulty, outcome: e.outcome }));
  const week = evs.filter((e) => e.created_at > weekAgo);
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  const meetings = (xs: EvRow[]) => xs.filter((e) => e.outcome === "reunion_agendada").length;

  if (user.role !== "coach" || target) {
    const uid = target ?? user.id;
    return Response.json({
      week: { calls: week.length, avg: avg(week.map((e) => e.score)), best: week.length ? Math.max(...week.map((e) => e.score)) : null, meetings: meetings(week) },
      month: { calls: evs.length, avg: avg(evs.map((e) => e.score)), meetings: meetings(evs) },
      criteria: criteriaAverages(evs),
      timeline,
      userId: uid,
    });
  }

  const hunters = all<{ id: number; name: string; email: string; role: string; has_pin: number }>(
    "SELECT id, name, email, role, (pin_hash IS NOT NULL) AS has_pin FROM users WHERE active = 1 ORDER BY name",
  );
  const assignments = all<AssignmentRow>("SELECT * FROM assignments WHERE archived = 0");
  const members = all<{ assignment_id: number; user_id: number }>("SELECT assignment_id, user_id FROM assignment_members");
  const team = hunters.map((h) => {
    const mine = evs.filter((e) => e.user_id === h.id);
    const mineWeek = mine.filter((e) => e.created_at > weekAgo);
    const myAssignments = assignments.filter((a) => members.some((m) => m.assignment_id === a.id && m.user_id === h.id));
    const progress = myAssignments.map((a) => ({ id: a.id, title: a.title, due_date: a.due_date, ...progressFor(a, h.id) }));
    return {
      ...h,
      week: { calls: mineWeek.length, avg: avg(mineWeek.map((e) => e.score)), meetings: meetings(mineWeek) },
      month: { calls: mine.length, avg: avg(mine.map((e) => e.score)) },
      last: mine.length ? mine[mine.length - 1].created_at : null,
      assignments: progress,
      weakest: criteriaAverages(mine).slice(0, 2),
    };
  });
  return Response.json({
    team,
    week: { calls: week.length, avg: avg(week.map((e) => e.score)), meetings: meetings(week) },
    criteria: criteriaAverages(evs),
    timeline,
  });
});
