import { pesos } from "@/lib/formato";

/** Monto en pesos con su unidad ("1.000.000 COP"). */
export const cop = pesos;

const COLORES: Record<string, string> = {
  borrador: "bg-slate-100 text-slate-700",
  subida: "bg-blue-100 text-blue-800",
  en_revision: "bg-amber-100 text-amber-800",
  corregida: "bg-orange-100 text-orange-800",
  aprobada: "bg-emerald-100 text-emerald-800",
  rechazada: "bg-red-100 text-red-800",
  descartada: "bg-slate-200 text-slate-600",
  publicada: "bg-teal-100 text-teal-800",
};
const NOMBRES: Record<string, string> = {
  borrador: "Borrador", subida: "Subida", en_revision: "En revisión", corregida: "Corregida (pendiente de aprobación)",
  aprobada: "Aprobada", rechazada: "Rechazada (con observaciones)", descartada: "Descartada", publicada: "Publicada", en_ejecucion: "En ejecución",
  completada: "Completada", cancelada: "Cancelada",
};
export const nombreEstado = (e: string) => NOMBRES[e] ?? e;

export function Badge({ estado }: { estado: string }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${COLORES[estado] ?? "bg-slate-100 text-slate-700"}`}>{nombreEstado(estado)}</span>;
}
