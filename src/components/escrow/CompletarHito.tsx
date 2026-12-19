"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { firmarConWallet, post } from "@/components/habilitacion/firmar";

// Grupo: firma en su wallet que el hito está completado (evidencia = hash SHA-256 + descripción).
export default function CompletarHito({ hitoId }: { hitoId: string }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [paso, setPaso] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function completar() {
    setCargando(true);
    setError(null);
    try {
      setPaso("Preparando la transacción…");
      const p = await post("/api/escrow/hito/completar/preparar", { hitoId });
      if (!p.yaCompletado) {
        setPaso("Firma en tu wallet…");
        const xdr = await firmarConWallet(String(p.xdr));
        setPaso("Enviando…");
        await post("/api/escrow/hito/completar/confirmar", { hitoId, xdr });
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se completó la operación.");
    } finally {
      setCargando(false);
      setPaso("");
    }
  }

  return (
    <div className="mt-3">
      <button onClick={completar} disabled={cargando} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
        {cargando ? paso || "Procesando…" : "Marcar hito como completado en el escrow"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
