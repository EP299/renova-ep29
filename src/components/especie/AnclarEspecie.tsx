"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { firmarConWallet, post } from "@/components/habilitacion/firmar";

const TITULO = { validacion: "Anclar validación en Stellar", entrega: "Anclar entrega en Stellar" } as const;

/** RS: prepara el ancla, la firma en su wallet y la envía. En la cadena solo van una etiqueta y un hash. */
export default function AnclarEspecie({ id, paso }: { id: string; paso: "validacion" | "entrega" }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function anclar() {
    setCargando(true);
    setError(null);
    try {
      setMsg("Preparando…");
      const r = await post(`/api/especie/${id}/ancla/preparar`, { paso });
      setMsg("Firma el ancla en tu wallet…");
      const xdr = await firmarConWallet(String(r.xdr));
      setMsg("Enviando a la red…");
      await post(`/api/especie/${id}/ancla/confirmar`, { paso, xdr });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se completó el ancla.");
    } finally {
      setCargando(false);
      setMsg("");
    }
  }

  return (
    <div>
      <button disabled={cargando} onClick={anclar} className="rounded-lg border border-emerald-700 px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50">
        {cargando ? msg || "Procesando…" : TITULO[paso]}
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
