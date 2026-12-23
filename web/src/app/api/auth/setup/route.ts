import { countUsers, createSession, hashPin, normalizeEmail, validPin, getUser } from "@/lib/auth";
import { body, route } from "@/lib/api";
import { run } from "@/lib/db";

// Primer arranque: si no hay usuarios, se crea el primer coach.
export const GET = route(async () => Response.json({ needsSetup: countUsers() === 0 }));

export const POST = route(async (req) => {
  if (countUsers() > 0) return Response.json({ error: "Ya está configurado" }, { status: 409 });
  const b = await body<{ name?: string; email?: string; pin?: string }>(req);
  if (!b.name?.trim() || !b.email?.includes("@")) return Response.json({ error: "Nombre y correo válidos" }, { status: 400 });
  if (!validPin(b.pin)) return Response.json({ error: "El PIN debe tener 4 dígitos" }, { status: 400 });
  const { hash, salt } = hashPin(b.pin);
  const { id } = run(
    "INSERT INTO users (email, name, role, pin_hash, pin_salt, created_at) VALUES (?, ?, 'coach', ?, ?, ?)",
    normalizeEmail(b.email),
    b.name.trim(),
    hash,
    salt,
    Date.now(),
  );
  await createSession(id);
  return Response.json({ ok: true, user: getUser(id) });
});
