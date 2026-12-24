import { normalizeEmail, requireCoach } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { all, logChange, one, run } from "@/lib/db";

export const GET = route(async () => {
  await requireCoach();
  const users = all(
    "SELECT id, email, name, role, active, (pin_hash IS NOT NULL) AS has_pin, created_at FROM users ORDER BY role, name",
  );
  return Response.json({ users });
});

export const POST = route(async (req) => {
  const me = await requireCoach();
  const b = await body<{ name?: string; email?: string; role?: string }>(req);
  const email = normalizeEmail(b.email ?? "");
  if (!b.name?.trim() || !email.includes("@")) return Response.json({ error: "Nombre y correo válidos" }, { status: 400 });
  const role = b.role === "coach" ? "coach" : "hunter";
  if (one("SELECT 1 FROM users WHERE email = ?", email)) return Response.json({ error: "Ese correo ya existe" }, { status: 409 });
  const { id } = run("INSERT INTO users (email, name, role, created_at) VALUES (?, ?, ?, ?)", email, b.name.trim(), role, Date.now());
  logChange("usuarios", me.name, `Agregó a ${b.name.trim()} como ${role === "coach" ? "coach" : "hunter"}`, email);
  return Response.json({ ok: true, id });
});
