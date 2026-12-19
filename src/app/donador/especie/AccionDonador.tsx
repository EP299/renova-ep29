"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CancelarEspecie({ id }: { id: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function cancelar() {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(`/api/especie/${id}/avanzar`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ estado: "cancelada", motivo }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "No se pudo cancelar."); return; }
      router.refresh();
    } catch { setError("Error de red. Intenta de nuevo."); } finally { setOcupado(false); }
  }

  if (!abierto) return <button onClick={() => setAbierto(true)} className="text-sm text-red-700 underline">Cancelar donación</button>;
  return (
    <div className="space-y-2">
      <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo (mínimo 5 caracteres)" aria-label="Motivo de la cancelación" className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
      <button disabled={ocupado} onClick={cancelar} className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50">Confirmar cancelación</button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
