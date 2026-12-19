import { ETIQUETA_ESPECIE, type MovimientoDetallado } from "@/lib/dominio/especie";

/** Línea de tiempo de custodia. Muestra el detalle del lugar solo si el movimiento lo trae (vistas autorizadas). */
export default function LineaTiempo({ movimientos }: { movimientos: MovimientoDetallado[] }) {
  return (
    <ol className="mt-3 space-y-1 border-l-2 border-slate-200 pl-4 text-sm">
      {movimientos.map((m, i) => (
        <li key={i}>
          <span className="font-medium">{ETIQUETA_ESPECIE[m.estado]}</span>
          <span className="text-slate-500"> · {new Date(m.fecha).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}</span>
          {m.zona && <span> · {m.zona}</span>}
          {m.detalle && <span className="text-slate-600"> · lugar: {m.detalle}</span>}
          {m.nota && <span className="block text-xs text-slate-500">{m.nota}</span>}
        </li>
      ))}
    </ol>
  );
}
