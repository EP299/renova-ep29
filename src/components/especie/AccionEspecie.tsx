"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Campo = "zona" | "detalle" | "motivo";
const ETIQ: Record<Campo, string> = { zona: "Zona general (municipio o barrio)", detalle: "Detalle del lugar (privado, no se publica)", motivo: "Motivo" };

/** Botón que envía un cambio de estado a /api/especie/[id]/avanzar (o a otra ruta) con los campos que pida. */
export default function AccionEspecie({ id, estado, etiqueta, campos = [], ruta, variante = "primaria" }: {
  id: string; estado?: string; etiqueta: string; campos?: Campo[]; ruta?: string; variante?: "primaria" | "peligro";
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(campos.length === 0);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar() {
    setError(null);
    setOcupado(true);
    try {
      const r = await fetch(ruta ?? `/api/especie/${id}/avanzar`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(estado ? { estado } : {}), ...valores }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "No se pudo guardar."); return; }
      router.refresh();
    } catch { setError("Error de red. Intenta de nuevo."); } finally { setOcupado(false); }
  }

  const clase = variante === "peligro" ? "border border-red-700 text-red-700" : "bg-emerald-700 text-white hover:bg-emerald-800";
  if (!abierto) return <button onClick={() => setAbierto(true)} className={`rounded-lg px-4 py-1.5 text-sm font-medium ${clase}`}>{etiqueta}</button>;
  return (
    <div className="space-y-2">
      {campos.map((c) => (
        <label key={c} className="block text-xs font-medium">{ETIQ[c]}
          <input value={valores[c] ?? ""} onChange={(e) => setValores({ ...valores, [c]: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
        </label>
      ))}
      <button disabled={ocupado} onClick={enviar} className={`rounded-lg px-4 py-1.5 text-sm font-medium disabled:opacity-50 ${clase}`}>{ocupado ? "Guardando..." : etiqueta}</button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
