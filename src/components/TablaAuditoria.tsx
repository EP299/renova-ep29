import { etiquetaAccion, etiquetaEntidad } from "@/lib/auditoria";
import type { FilaAuditoria } from "@/lib/dominio/admin";

/** Tabla de solo lectura de la bitácora: quién hizo qué y cuándo. */
export default function TablaAuditoria({ filas }: { filas: FilaAuditoria[] }) {
  if (filas.length === 0) return <p className="mt-6 text-slate-600">Aún no hay registros.</p>;
  return (
    <div className="mt-6 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 pr-3">Fecha</th><th className="pr-3">Quién</th><th className="pr-3">Qué hizo</th><th>Sobre</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id} className="border-b border-slate-100 align-top">
              <td className="py-2 pr-3 whitespace-nowrap">{new Date(f.fecha).toLocaleString("es-CO", { timeZone: "America/Bogota" })}</td>
              <td className="pr-3">{f.usuarioNombre ?? "—"}</td>
              <td className="pr-3">{etiquetaAccion(f.accion)}</td>
              <td className="text-xs text-slate-600">{etiquetaEntidad(f.entidad)}{f.entidadId ? ` · ${f.entidadId.slice(0, 8)}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
