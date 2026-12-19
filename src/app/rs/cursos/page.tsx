import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_ESTADO, listarGruposConProgreso } from "@/lib/dominio/cursos";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Cursos de fortalecimiento</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  await requireRole("rs");
  const grupos = await listarGruposConProgreso(db());
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Cursos de fortalecimiento</h1>
      <p className="mt-2 text-slate-600">Marca los cursos completados por cada grupo.</p>
      {grupos.length === 0 ? (
        <p className="mt-6 text-slate-600">Aún no hay grupos registrados.</p>
      ) : (
        <table className="mt-6 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Grupo</th>
              <th>Progreso</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {grupos.map((g) => (
              <tr key={g.grupoId} className="border-b border-slate-100">
                <td className="py-3 font-medium">{g.nombre}</td>
                <td>{g.completados} de {g.total}</td>
                <td>{ETIQUETA_ESTADO[g.estado]}</td>
                <td className="text-right">
                  <Link href={`/rs/cursos/${g.grupoId}`} className="text-emerald-700 underline">Gestionar</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
