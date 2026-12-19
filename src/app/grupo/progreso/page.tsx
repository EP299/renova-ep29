import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_ESTADO, grupoDeUsuario, progresoDeGrupo } from "@/lib/dominio/cursos";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Mi progreso</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  const u = await requireRole("grupo");
  const gid = await grupoDeUsuario(db(), u.id);
  const p = gid ? await progresoDeGrupo(db(), gid) : null;
  if (!p) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
        <h1 className="text-3xl font-bold">Mi progreso</h1>
        <p className="mt-4 text-slate-600">Tu usuario aún no tiene un grupo asociado.</p>
      </main>
    );
  }
  const pct = p.total ? Math.round((p.completados / p.total) * 100) : 0;
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Mi progreso de formación</h1>
      <p className="mt-2 text-slate-600">{p.nombre}</p>
      <p className="mt-4 font-medium">Estado: {ETIQUETA_ESTADO[p.estado]}</p>
      <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-sm text-slate-600">{p.completados} de {p.total} cursos ({pct}%)</p>
      <ul className="mt-6 space-y-2">
        {p.cursos.map((c) => (
          <li key={c.cursoId} className="rounded-xl border border-slate-200 p-4">
            <span className={c.completado ? "text-emerald-700" : "text-slate-700"}>
              {c.completado ? "✔ " : "☐ "}{c.nombre}
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
