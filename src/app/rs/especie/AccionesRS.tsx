"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ValidarEspecie({ id, valorEstimado }: { id: string; valorEstimado: number }) {
  const router = useRouter();
  const [valor, setValor] = useState(String(valorEstimado));
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(estado: "validada" | "rechazada") {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/especie/${id}/avanzar`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(estado === "validada" ? { estado, valorValidado: valor } : { estado, motivo }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "No se pudo guardar."); return; }
      router.refresh();
    } catch { setError("Error de red. Intenta de nuevo."); } finally { setOcupado(false); }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-2">
        <label className="block text-xs font-medium">Valor validado (COP)
          <input type="number" min="1" step="any" value={valor} onChange={(e) => setValor(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        </label>
        <button disabled={ocupado} onClick={() => enviar("validada")} className="rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">Validar</button>
      </div>
      <div className="space-y-2">
        <label className="block text-xs font-medium">Motivo del rechazo
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        </label>
        <button disabled={ocupado} onClick={() => enviar("rechazada")} className="rounded-lg border border-red-700 px-4 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50">Rechazar</button>
      </div>
      {error && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{error}</p>}
    </div>
  );
}
