import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { one, run } from "./db";

export type Role = "coach" | "hunter";
export interface User {
  id: number;
  email: string;
  name: string;
  role: Role;
  active: number;
  has_pin: number;
}

const COOKIE = "dojo_session";
const SESSION_DAYS = 30;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 10;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function hashPin(pin: string, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(pin, salt, 32).toString("hex");
  return { hash, salt };
}

export function validPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4}$/.test(pin);
}

const USER_COLS = "id, email, name, role, active, (pin_hash IS NOT NULL) AS has_pin";

export function findUserByEmail(email: string) {
  return one<User & { pin_hash: string | null; pin_salt: string | null; failed_attempts: number; locked_until: number | null }>(
    `SELECT ${USER_COLS}, pin_hash, pin_salt, failed_attempts, locked_until FROM users WHERE email = ?`,
    normalizeEmail(email),
  );
}

export function getUser(id: number) {
  return one<User>(`SELECT ${USER_COLS} FROM users WHERE id = ?`, id);
}

export type LoginResult =
  | { ok: true; user: User }
  | { ok: false; error: string; needsPin?: boolean; setPin?: boolean };

/**
 * Login en dos pasos: primero el correo (si el usuario no tiene PIN, se le pide crearlo),
 * luego el PIN de 4 dígitos.
 */
export function attemptLogin(email: string, pin?: string, newPin?: string): LoginResult {
  const u = findUserByEmail(email);
  if (!u || !u.active) return { ok: false, error: "No encontramos ese correo. Pídele a tu coach que te agregue." };
  const now = Date.now();
  if (u.locked_until && u.locked_until > now) {
    const min = Math.ceil((u.locked_until - now) / 60000);
    return { ok: false, error: `Demasiados intentos. Prueba de nuevo en ${min} min.` };
  }
  if (!u.pin_hash) {
    if (!newPin) return { ok: false, error: "", setPin: true };
    if (!validPin(newPin)) return { ok: false, error: "El PIN debe tener 4 dígitos.", setPin: true };
    const { hash, salt } = hashPin(newPin);
    run("UPDATE users SET pin_hash = ?, pin_salt = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?", hash, salt, u.id);
    return { ok: true, user: getUser(u.id)! };
  }
  if (!pin) return { ok: false, error: "", needsPin: true };
  const { hash } = hashPin(pin, u.pin_salt!);
  const good = crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(u.pin_hash, "hex"));
  if (!good) {
    const attempts = u.failed_attempts + 1;
    const lock = attempts >= MAX_ATTEMPTS ? now + LOCK_MINUTES * 60000 : null;
    run("UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?", lock ? 0 : attempts, lock, u.id);
    return { ok: false, error: lock ? `PIN incorrecto. Cuenta bloqueada ${LOCK_MINUTES} minutos.` : "PIN incorrecto.", needsPin: true };
  }
  run("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?", u.id);
  return { ok: true, user: getUser(u.id)! };
}

export async function createSession(userId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = Date.now() + SESSION_DAYS * 86400000;
  run("INSERT INTO sessions(token, user_id, expires_at) VALUES (?, ?, ?)", token, userId, expires);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.DOJO_INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) run("DELETE FROM sessions WHERE token = ?", t);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (!t) return null;
  const s = one<{ user_id: number; expires_at: number }>("SELECT user_id, expires_at FROM sessions WHERE token = ?", t);
  if (!s || s.expires_at < Date.now()) return null;
  const u = getUser(s.user_id);
  if (!u || !u.active) return null;
  return u;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "No has iniciado sesión");
  return u;
}

export async function requireCoach(): Promise<User> {
  const u = await requireUser();
  if (u.role !== "coach") throw new HttpError(403, "Solo para coaches");
  return u;
}

export function countUsers(): number {
  return one<{ n: number }>("SELECT COUNT(*) AS n FROM users")!.n;
}
