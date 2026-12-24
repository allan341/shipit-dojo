import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// Base de datos local (un archivo SQLite). Para producción se puede apuntar
// DOJO_DATA_DIR a un volumen persistente.
export const DATA_DIR = process.env.DOJO_DATA_DIR || path.join(process.cwd(), "data");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('coach','hunter')),
  pin_hash TEXT,
  pin_salt TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  instructions TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL REFERENCES users(id),
  start_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  target_calls INTEGER NOT NULL DEFAULT 10,
  min_score INTEGER NOT NULL DEFAULT 70,
  count_rule TEXT NOT NULL DEFAULT 'all' CHECK (count_rule IN ('all','passed')),
  strictness INTEGER NOT NULL DEFAULT 3,
  focus_preset TEXT NOT NULL DEFAULT 'general',
  weights TEXT NOT NULL,
  custom_criterion TEXT NOT NULL DEFAULT '',
  persona_ids TEXT NOT NULL DEFAULT '[]',
  difficulties TEXT NOT NULL DEFAULT '["facil","medio","dificil"]',
  archived INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS assignment_members (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  personal_note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (assignment_id, user_id)
);

CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  assignment_id INTEGER REFERENCES assignments(id),
  persona_id TEXT NOT NULL,
  mood TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','live','ended','evaluating','evaluated','eval_error')),
  end_reason TEXT,
  started_at INTEGER,
  ended_at INTEGER,
  duration_sec REAL,
  transcript TEXT NOT NULL DEFAULT '[]',
  llm_messages TEXT NOT NULL DEFAULT '[]',
  metrics TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS evaluations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_id INTEGER NOT NULL REFERENCES calls(id),
  model TEXT NOT NULL,
  strictness INTEGER NOT NULL,
  rubric TEXT NOT NULL,
  result TEXT NOT NULL,
  score INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  personal_ok INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  call_id INTEGER NOT NULL REFERENCES calls(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  turn_index INTEGER,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS change_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  who TEXT NOT NULL,
  summary TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_calls_user ON calls(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_calls_assignment ON calls(assignment_id);
CREATE INDEX IF NOT EXISTS idx_eval_call ON evaluations(call_id, created_at);
`;

const g = globalThis as unknown as { __dojoDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__dojoDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(path.join(DATA_DIR, "audio"), { recursive: true });
    const d = new DatabaseSync(path.join(DATA_DIR, "dojo.db"));
    d.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    d.exec(SCHEMA);
    // Migraciones simples (columnas nuevas en bases ya creadas).
    try {
      d.exec("ALTER TABLE calls ADD COLUMN pace TEXT NOT NULL DEFAULT 'normal'");
    } catch {}
    g.__dojoDb = d;
  }
  return g.__dojoDb;
}

type Row = Record<string, unknown>;

export function one<T = Row>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db().prepare(sql).get(...params) as T | undefined;
}

export function all<T = Row>(sql: string, ...params: (string | number | null)[]): T[] {
  return db().prepare(sql).all(...params) as T[];
}

export function run(sql: string, ...params: (string | number | null)[]) {
  const r = db().prepare(sql).run(...params);
  return { id: Number(r.lastInsertRowid), changes: Number(r.changes) };
}

export function getSetting(key: string, fallback: string): string {
  const r = one<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  return r?.value ?? fallback;
}

export function setSetting(key: string, value: string) {
  run("INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, value);
}

/** Registro de cambios hechos dentro de la app (ajustes, usuarios, tareas). */
export type ChangeKind = "ajustes" | "usuarios" | "tareas";
export function logChange(kind: ChangeKind, who: string, summary: string, detail = "") {
  try {
    run("INSERT INTO change_log (at, kind, who, summary, detail) VALUES (?, ?, ?, ?, ?)", Date.now(), kind, who, summary, detail);
  } catch (e) {
    console.warn("[cambios] no se pudo registrar:", e instanceof Error ? e.message : e);
  }
}
