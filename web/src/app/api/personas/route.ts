import { requireUser } from "@/lib/auth";
import { route } from "@/lib/api";
import { PERSONAS } from "@/content/personas";
import { all } from "@/lib/db";

// Los hunters solo ven lo que verían antes de llamar (ficha pública). El coach ve todo.
export const GET = route(async () => {
  const user = await requireUser();
  const stats = all<{ persona_id: string; n: number; avg: number | null }>(
    `SELECT c.persona_id, COUNT(*) AS n, AVG(e.score) AS avg FROM calls c
     LEFT JOIN evaluations e ON e.id = (SELECT MAX(id) FROM evaluations WHERE call_id = c.id)
     WHERE c.status IN ('evaluated') ${user.role === "coach" ? "" : "AND c.user_id = " + user.id} GROUP BY c.persona_id`,
  );
  const byId = new Map(stats.map((s) => [s.persona_id, s]));
  const personas = PERSONAS.map((p) => {
    const s = byId.get(p.id);
    const pub = {
      id: p.id,
      difficulty: p.difficulty,
      name: p.name,
      role: p.role,
      store: p.store,
      brief: p.brief,
      gender: p.gender,
      age: p.age,
      calls: s?.n ?? 0,
      avgScore: s?.avg != null ? Math.round(s.avg) : null,
    };
    return user.role === "coach" ? { ...p, ...pub } : pub;
  });
  return Response.json({ personas });
});
