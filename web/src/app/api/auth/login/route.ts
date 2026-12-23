import { attemptLogin, createSession, normalizeEmail } from "@/lib/auth";
import { body, route } from "@/lib/api";

export const POST = route(async (req) => {
  const b = await body<{ email?: string; pin?: string; newPin?: string }>(req);
  if (!b.email) return Response.json({ error: "Ingresa tu correo" }, { status: 400 });
  const r = attemptLogin(normalizeEmail(b.email), b.pin, b.newPin);
  if (!r.ok) return Response.json({ error: r.error, needsPin: r.needsPin ?? false, setPin: r.setPin ?? false }, { status: r.error ? 401 : 200 });
  await createSession(r.user.id);
  return Response.json({ ok: true, user: r.user });
});
