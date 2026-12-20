import { ODS_FUNDACION } from "@/lib/dominio/campanas";

/** Línea temática y ODS de una campaña (RF-45). No dibuja nada si no hay datos. */
export default function Etiquetas({ linea, ods }: { linea?: string | null; ods?: string[] | null }) {
  const lista = (ods ?? []).map((n) => ODS_FUNDACION.find((o) => o.numero === n)).filter((o): o is { numero: string; nombre: string } => !!o);
  if (!linea && lista.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" aria-label="Clasificación de la campaña">
      {linea && <li className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-800 ring-1 ring-emerald-200">{linea}</li>}
      {lista.map((o) => (
        <li key={o.numero} title={`ODS ${o.numero}: ${o.nombre}`} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">ODS {o.numero}</li>
      ))}
    </ul>
  );
}
