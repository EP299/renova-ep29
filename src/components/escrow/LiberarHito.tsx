"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { firmarConWallet, post } from "@/components/habilitacion/firmar";

// RS: dos firmas en su wallet (aprobar el hito en el escrow y liberar sus fondos).
export default function LiberarHito({ hitoId }: { hitoId: string }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [paso, setPaso] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function ejecutar(p: "aprobar" | "liberar") {
    const prep = await post("/api/escrow/hito/liberar/preparar", { hitoId, paso: p });
    if (prep.yaHecho) return;
    setPaso(p === "aprobar" ? "Firma la aprobación del hito…" : "Firma la liberación de fondos…");
    const xdr = await firmarConWallet(String(prep.xdr));
    setPaso("Enviando…");
    await post("/api/escrow/hito/liberar/confirmar", { hitoId, paso: p, xdr });
  }

  async function liberar() {
    setCargando(true);
    setError(null);
    try {
      await ejecutar("aprobar");
      await ejecutar("liberar");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se completó la liberación.");
    } finally {
      setCargando(false);
      setPaso("");
    }
  }

  return (
    <div className="mt-3">
      <button onClick={liberar} disabled={cargando} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
        {cargando ? paso || "Procesando…" : "Liberar fondos"}
      </button>
      <p className="mt-1 text-xs text-slate-500">Se piden dos firmas: aprobar el hito y liberar sus fondos.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
