"use client";

import { useState } from "react";

export default function CopiarEnlace({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <button type="button" onClick={copiar} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 print:hidden">
      {copiado ? "Copiado" : "Copiar enlace"}
    </button>
  );
}
