import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listarCatalogo } from "@/lib/dominio/cursos";
import { alternarActivoCurso, crear, renombrar } from "./actions";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Catálogo de cursos</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  await requireRole("admin");
  const cursos = await listarCatalogo(db());
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Link href="/admin" className="text-sm text-emerald-700 underline">Volver al panel</Link>
      <h1 className="mt-2 text-3xl font-bold">Catálogo de cursos</h1>
      <p className="mt-2 text-slate-600">
        Los cursos no se eliminan: se desactivan. Al crear o desactivar un curso se recalcula el estado de los grupos.
      </p>
      <form action={crear} className="mt-6 flex gap-2">
        <input
          name="nombre" required minLength={3} maxLength={80} placeholder="Nombre del nuevo curso"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white hover:bg-emerald-800">Crear curso</button>
      </form>
      {cursos.length === 0 ? (
        <p className="mt-6 text-slate-600">Aún no hay cursos.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {cursos.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-4">
              <form action={renombrar} className="flex flex-1 gap-2">
                <input type="hidden" name="cursoId" value={c.id} />
                <input
                  name="nombre" defaultValue={c.nombre} required minLength={3} maxLength={80}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">Renombrar</button>
              </form>
              <span className={c.activo ? "text-sm text-emerald-700" : "text-sm text-slate-500"}>
                {c.activo ? "Activo" : "Inactivo"}
              </span>
              <form action={alternarActivoCurso}>
                <input type="hidden" name="cursoId" value={c.id} />
                <input type="hidden" name="activo" value={String(!c.activo)} />
                <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
                  {c.activo ? "Desactivar" : "Activar"}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
