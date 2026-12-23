import { requireUser } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { all } from "@/lib/db";
import { createCall } from "@/lib/calls";
import { evaluationsFor } from "@/lib/evaluate";
import { getPersona } from "@/content/personas";

export const GET = route(async (req) => {
  const user = await requireUser();
  const url = new URL(req.url);
  const userId = user.role === "coach" && url.searchParams.get("userId") ? Number(url.searchParams.get("userId")) : user.role === "coach" && url.searchParams.get("all") === "1" ? null : user.id;
  const limit = Math.min(200, Number(url.searchParams.get("limit") ?? 50));
  const rows = all<{ id: number; user_id: number; assignment_id: number | null; persona_id: string; status: string; duration_sec: number | null; created_at: number; name: string; title: string | null }>(
    `SELECT c.id, c.user_id, c.assignment_id, c.persona_id, c.status, c.duration_sec, c.created_at, u.name, a.title
     FROM calls c JOIN users u ON u.id = c.user_id LEFT JOIN assignments a ON a.id = c.assignment_id
     WHERE c.status != 'ready' ${userId ? "AND c.user_id = ?" : ""} ORDER BY c.created_at DESC LIMIT ${limit}`,
    ...(userId ? [userId] : []),
  );
  const evals = new Map(evaluationsFor(rows.map((r) => r.id)).map((e) => [e.call_id, e]));
  return Response.json({
    calls: rows.map((r) => {
      const p = getPersona(r.persona_id);
      return { ...r, persona_name: p?.name, store_name: p?.store.name, difficulty: p?.difficulty, evaluation: evals.get(r.id) ?? null };
    }),
  });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const b = await body<{ assignmentId?: number; personaId?: string }>(req);
  const id = createCall(user, { assignmentId: b.assignmentId ?? null, personaId: b.personaId ?? null });
  return Response.json({ ok: true, id });
});
