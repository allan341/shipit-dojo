"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useMe } from "@/components/AppShell";
import { CallRowLink, Empty, PageTitle, Spinner } from "@/components/ui";

export default function CallsPage() {
  const { me } = useMe();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [calls, setCalls] = useState<any[] | null>(null);
  const [users, setUsers] = useState<{ id: number; name: string }[]>([]);
  const [userId, setUserId] = useState<string>("");

  useEffect(() => {
    if (me.role === "coach") api<{ users: { id: number; name: string }[] }>("/api/users").then((r) => setUsers(r.users));
  }, [me.role]);
  useEffect(() => {
    setCalls(null);
    const q = me.role === "coach" ? (userId ? `?userId=${userId}&limit=200` : "?all=1&limit=200") : "?limit=200";
    api<{ calls: unknown[] }>(`/api/calls${q}`).then((r) => setCalls(r.calls));
  }, [me.role, userId]);

  return (
    <div>
      <PageTitle
        title={me.role === "coach" ? "Llamados del equipo" : "Mis llamados"}
        actions={
          me.role === "coach" && (
            <select className="input" value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Todo el equipo</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          )
        }
      />
      {!calls ? <Spinner /> : calls.length === 0 ? <Empty>No hay llamados todavía.</Empty> : <div className="card">{calls.map((c) => <CallRowLink key={c.id} c={c} showName={me.role === "coach"} />)}</div>}
    </div>
  );
}
