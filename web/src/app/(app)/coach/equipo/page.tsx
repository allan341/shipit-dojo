"use client";
import { useEffect, useState } from "react";
import { api, fdate } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import { Badge, PageTitle, Spinner } from "@/components/ui";

interface U {
  id: number;
  email: string;
  name: string;
  role: string;
  active: number;
  has_pin: number;
  created_at: number;
}

export default function Team() {
  const { me } = useMe();
  const [users, setUsers] = useState<U[] | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("hunter");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const load = () => api<{ users: U[] }>("/api/users").then((r) => setUsers(r.users));
  useEffect(() => {
    load();
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await api("/api/users", { body: { name, email, role } });
      setMsg(`Listo. ${name} entra en esta misma dirección con ${email} y crea su PIN la primera vez.`);
      setName("");
      setEmail("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    }
  }

  async function patch(id: number, body: object, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    try {
      await api(`/api/users/${id}`, { method: "PATCH", body });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error");
    }
  }

  return (
    <div>
      <PageTitle title="Usuarios" subtitle="Cada persona entra con su correo y un PIN de 4 dígitos que crea la primera vez." />
      <form onSubmit={add} className="card mb-6 grid gap-3 p-5 md:grid-cols-[1fr_1.3fr_auto_auto] md:items-end">
        <div>
          <label className="label">Nombre</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required placeholder="Nombre Apellido" />
        </div>
        <div>
          <label className="label">Correo</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nombre@shipit.cl" />
        </div>
        <div>
          <label className="label">Rol</label>
          <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="hunter">Hunter</option>
            <option value="coach">Coach</option>
          </select>
        </div>
        <button className="btn-primary">Agregar</button>
        {msg && <p className="text-sm text-emerald-700 md:col-span-4">{msg}</p>}
        {error && <p className="text-sm text-red-600 md:col-span-4">{error}</p>}
      </form>
      {!users ? (
        <Spinner />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Correo</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">PIN</th>
                <th className="px-4 py-3">Creado</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={`border-b border-slate-50 ${u.active ? "" : "opacity-50"}`}>
                  <td className="px-4 py-3 font-semibold">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">{u.role === "coach" ? <Badge tone="navy">Coach</Badge> : <Badge>Hunter</Badge>}</td>
                  <td className="px-4 py-3">{u.has_pin ? <Badge tone="green">Creado</Badge> : <Badge tone="amber">Pendiente</Badge>}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fdate(u.created_at, false)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {u.has_pin ? (
                      <button className="mr-3 text-xs text-star" onClick={() => patch(u.id, { resetPin: true }, `¿Reiniciar el PIN de ${u.name}? Tendrá que crear uno nuevo al entrar.`)}>
                        Reiniciar PIN
                      </button>
                    ) : null}
                    {u.id !== me.id && (
                      <button className="text-xs text-slate-500" onClick={() => patch(u.id, { active: !u.active })}>
                        {u.active ? "Desactivar" : "Activar"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
