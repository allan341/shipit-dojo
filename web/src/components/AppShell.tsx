"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, type Me } from "@/lib/client";
import { Spinner } from "./ui";

const MeCtx = createContext<{ me: Me; mode: string } | null>(null);
export function useMe() {
  const v = useContext(MeCtx);
  if (!v) throw new Error("useMe fuera de AppShell");
  return v;
}

const HUNTER_NAV = [
  { href: "/inicio", label: "Mis tareas" },
  { href: "/personajes", label: "Practicar" },
  { href: "/llamadas", label: "Mis llamados" },
];
const COACH_NAV = [
  { href: "/coach", label: "Equipo" },
  { href: "/coach/tareas", label: "Tareas" },
  { href: "/llamadas", label: "Llamados" },
  { href: "/personajes", label: "Personajes" },
  { href: "/coach/equipo", label: "Usuarios" },
  { href: "/coach/cambios", label: "Cambios" },
  { href: "/ajustes", label: "Ajustes" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ me: Me; mode: string } | null>(null);
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    api<{ user: Me | null; mode: string }>("/api/me")
      .then((r) => {
        if (!r.user) router.replace("/login");
        else setState({ me: r.user, mode: r.mode });
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  if (!state)
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner label="Cargando…" />
      </div>
    );

  const nav = state.me.role === "coach" ? COACH_NAV : HUNTER_NAV;
  const inCall = /^\/llamada\/\d+$/.test(path);

  return (
    <MeCtx.Provider value={state}>
      <header className="bg-navy text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href={state.me.role === "coach" ? "/coach" : "/inicio"} className="flex items-center gap-2 font-bold tracking-tight">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-star text-sm">S</span>
            <span>
              Dojo <span className="text-maxblue">Shipit</span>
            </span>
          </Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {nav.map((n) => {
              const active = path === n.href || (n.href !== "/coach" && path.startsWith(n.href + "/")) || (n.href === "/coach" && path === "/coach");
              return (
                <Link key={n.href} href={n.href} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${active ? "bg-white/15 font-semibold" : "text-slate-300 hover:text-white"}`}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:block text-slate-300">
              {state.me.name} · {state.me.role === "coach" ? "Coach" : "Hunter"}
            </span>
            <button
              className="rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10 hover:text-white"
              onClick={async () => {
                await api("/api/auth/logout", { method: "POST" });
                router.replace("/login");
              }}
            >
              Salir
            </button>
          </div>
        </div>
      </header>
      {state.mode === "demo" && (
        <div className="bg-amber-100 text-amber-900 text-sm">
          <div className="mx-auto max-w-6xl px-4 py-2">
            <b>Modo demo:</b> no hay API key de Anthropic configurada, así que los clientes y el evaluador responden con reglas simples. Para la calidad real (Claude Opus 5.5), configura la API key (ver README).
          </div>
        </div>
      )}
      <main className={`mx-auto w-full ${inCall ? "max-w-5xl" : "max-w-6xl"} flex-1 px-4 py-8`}>{children}</main>
    </MeCtx.Provider>
  );
}
