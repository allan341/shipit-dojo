import { attemptLogin, createSession, normalizeEmail } from "@/lib/auth";
import { body, route } from "@/lib/api";

// Límite por conexión (además del bloqueo por cuenta): la app queda expuesta a internet
// por un túnel, así que se frena a quien pruebe muchos PIN o muchos correos.
const WINDOW_MS = 10 * 60_000;
const MAX_FAILS_PER_IP = 15;
const fails = new Map<string, number[]>();

function clientIp(req: Request) {
  // Por el link fijo (Worker en workers.dev) todas las visitas llegan desde Cloudflare: el Worker
  // manda la IP real con una clave que solo conocen él y la app.
  const key = process.env.DOJO_PROXY_KEY;
  if (key && req.headers.get("x-dojo-proxy-key") === key) {
    const real = req.headers.get("x-dojo-client-ip");
    if (real) return real;
  }
  return req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
function recentFails(ip: string) {
  const now = Date.now();
  const list = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  fails.set(ip, list);
  return list;
}

export const POST = route(async (req) => {
  const ip = clientIp(req);
  if (recentFails(ip).length >= MAX_FAILS_PER_IP)
    return Response.json({ error: "Demasiados intentos desde esta conexión. Prueba de nuevo en 10 minutos." }, { status: 429 });
  const b = await body<{ email?: string; pin?: string; newPin?: string }>(req);
  if (!b.email) return Response.json({ error: "Ingresa tu correo" }, { status: 400 });
  const r = attemptLogin(normalizeEmail(b.email), b.pin, b.newPin);
  if (!r.ok) {
    if (r.error) recentFails(ip).push(Date.now());
    return Response.json({ error: r.error, needsPin: r.needsPin ?? false, setPin: r.setPin ?? false }, { status: r.error ? 401 : 200 });
  }
  await createSession(r.user.id);
  return Response.json({ ok: true, user: r.user });
});
