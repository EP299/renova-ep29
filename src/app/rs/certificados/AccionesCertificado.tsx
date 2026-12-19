"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function EmitirCertificado({ aporteId }: { aporteId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function emitir() {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch("/api/certificados/emitir", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ aporteId }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "No se pudo emitir."); return; }
      router.refresh();
    } catch {
      setError("Error de red. Intenta de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div>
      <button disabled={ocupado} onClick={emitir} className="rounded-lg bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50">Emitir certificado</button>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
