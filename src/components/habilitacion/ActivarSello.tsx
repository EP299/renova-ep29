"use client";

import { useState } from "react";
import { firmarConWallet, post } from "./firmar";

export default function ActivarSello() {
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function activar() {
    setCargando(true);
    setError(null);
    try {
      const { xdr } = await post("/api/habilitacion/trustline/preparar");
      const firmado = await firmarConWallet(String(xdr));
      await post("/api/habilitacion/trustline/confirmar", { xdr: firmado });
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se completó la activación.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div>
      <button onClick={activar} disabled={cargando} className="rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-60">
        {cargando ? "Esperando firma…" : "Activar mi Sello Renova"}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
