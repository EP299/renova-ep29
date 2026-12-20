import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listarAuditoria } from "@/lib/dominio/admin";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Auditoría</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  await requireRole("admin");
  const filas = await listarAuditoria(db(), 100);
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Auditoría</h1>
      <p className="mt-2 text-slate-600">Últimas 100 acciones registradas.</p>
      {filas.length === 0 ? (
        <p className="mt-6 text-slate-600">Aún no hay registros.</p>
      ) : (
        <div className="mt-6 overflow-x-auto"><table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Fecha</th>
              <th>Usuario</th>
              <th>Acción</th>
              <th>Entidad</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.id} className="border-b border-slate-100">
                <td className="py-2">{new Date(f.fecha).toLocaleString("es")}</td>
                <td>{f.usuarioNombre ?? "—"}</td>
                <td className="font-mono text-xs">{f.accion}</td>
                <td className="font-mono text-xs">{f.entidad}{f.entidadId ? ` ${f.entidadId.slice(0, 8)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
    </main>
  );
}
