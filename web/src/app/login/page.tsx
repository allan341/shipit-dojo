"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

type Step = "email" | "pin" | "setpin" | "setup";

export default function Login() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ needsSetup: boolean }>("/api/auth/setup").then((r) => r.needsSetup && setStep("setup")).catch(() => {});
  }, []);
  useEffect(() => {
    if (step === "pin" || step === "setpin") pinRef.current?.focus();
  }, [step]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (step === "setup") {
        if (pin !== pin2) throw new Error("Los PIN no coinciden");
        await api("/api/auth/setup", { body: { name, email, pin } });
        router.replace("/coach");
        return;
      }
      if (step === "setpin" && pin !== pin2) throw new Error("Los PIN no coinciden");
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(step === "email" ? { email } : step === "pin" ? { email, pin } : { email, newPin: pin }),
      });
      const j = await r.json();
      if (j.ok) {
        router.replace(j.user.role === "coach" ? "/coach" : "/inicio");
        return;
      }
      if (j.setPin) setStep("setpin");
      else if (j.needsPin) setStep("pin");
      if (j.error) setError(j.error);
      setPin("");
      setPin2("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  const pinInput = (v: string, set: (s: string) => void, ref?: React.RefObject<HTMLInputElement | null>, label = "PIN de 4 dígitos") => (
    <div>
      <label className="label">{label}</label>
      <input
        ref={ref}
        className="input text-center text-2xl tracking-[0.6em] font-mono"
        inputMode="numeric"
        autoComplete="one-time-code"
        type="password"
        maxLength={4}
        value={v}
        onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 4))}
        required
        pattern="\d{4}"
      />
    </div>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-xl space-y-5">
        <div>
          <div className="flex items-center gap-2 text-xl font-bold text-navy">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-star text-white">S</span> Dojo Shipit
          </div>
          <p className="mt-2 text-sm text-slate-500">
            {step === "setup"
              ? "Primera vez: crea la cuenta de coach (head of sales)."
              : step === "setpin"
                ? "Primera vez que entras: crea tu PIN de 4 dígitos."
                : "Entrena tus llamados en frío con clientes simulados."}
          </p>
        </div>
        {step === "setup" && (
          <div>
            <label className="label">Tu nombre</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
        )}
        <div>
          <label className="label">Correo</label>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (step !== "setup") setStep("email");
            }}
            required
            autoFocus
            placeholder="nombre@shipit.cl"
          />
        </div>
        {(step === "pin" || step === "setpin" || step === "setup") && pinInput(pin, setPin, pinRef, step === "pin" ? "PIN" : "Crea tu PIN (4 dígitos)")}
        {(step === "setpin" || step === "setup") && pinInput(pin2, setPin2, undefined, "Repite el PIN")}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>
          {step === "email" ? "Continuar" : step === "pin" ? "Entrar" : "Guardar y entrar"}
        </button>
        {step === "pin" && <p className="text-xs text-slate-400 text-center">¿Olvidaste tu PIN? Pídele a tu coach que lo reinicie.</p>}
      </form>
    </div>
  );
}
