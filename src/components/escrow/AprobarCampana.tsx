"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { firmarConWallet, post } from "@/components/habilitacion/firmar";

// RS aprueba la campaña: crea el escrow en Trustless Work firmando con su wallet.
export default function AprobarCampana({ campanaId, deshabilitado }: { campanaId: string; deshabilitado?: boolean }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [paso, setPaso] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function aprobar() {
    setCargando(true);
    setError(null);
    try {
      setPaso("Preparando el escrow…");
      const p = await post("/api/escrow/crear/preparar", { campanaId });
      let signedXdr: string | undefined;
      if (!p.yaCreado) {
        setPaso("Firma la creación del escrow en tu wallet…");
        signedXdr = await firmarConWallet(String(p.xdr));
      }
      setPaso("Creando el escrow y aprobando…");
      await post("/api/escrow/crear/confirmar", { campanaId, signedXdr });
      router.push("/rs/campanas");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo crear el escrow.");
    } finally {
      setCargando(false);
      setPaso("");
    }
  }

  return (
    <div className="w-full sm:w-auto">
      <button type="button" disabled={cargando || deshabilitado} onClick={aprobar} className="rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-50">
        {cargando ? paso || "Procesando…" : "Aprobar"}
      </button>
      {error && <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </div>
  );
}
