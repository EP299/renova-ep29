import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_ESTADO, historialGrupo, progresoDeGrupo } from "@/lib/dominio/cursos";
import { alternarCurso } from "../actions";

type P = Promise<{ grupoId: string }>;

export default function Page({ params }: { params: P }) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Cursos del grupo</h1></main>}>
      <Contenido params={params} />
    </Suspense>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Contenido({ params }: { params: P }) {
  await connection();
  await requireRole("rs");
  const { grupoId } = await params;
  if (!UUID.test(grupoId)) notFound();
  const p = await progresoDeGrupo(db(), grupoId);
  if (!p) notFound();
  const historial = await historialGrupo(db(), grupoId, 10);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <Link href="/rs/cursos" className="text-sm text-emerald-700 underline">Volver a grupos</Link>
      <h1 className="mt-2 text-3xl font-bold">{p.nombre}</h1>
      <p className="mt-2 text-slate-600">
        Progreso: {p.completados} de {p.total} · Estado: {ETIQUETA_ESTADO[p.estado]}
      </p>
      {p.estado === "listo" && (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
          El grupo completó todos los cursos y está listo para habilitación.
        </p>
      )}
      <ul className="mt-6 space-y-3">
        {p.cursos.map((c) => (
          <li key={c.cursoId} className="rounded-xl border border-slate-200 p-4">
            <form action={alternarCurso} className="flex items-center justify-between gap-4">
              <input type="hidden" name="grupoId" value={p.grupoId} />
              <input type="hidden" name="cursoId" value={c.cursoId} />
              <input type="hidden" name="completado" value={String(!c.completado)} />
              <span className={c.completado ? "text-emerald-700" : ""}>
                {c.completado ? "✔ " : "☐ "}{c.nombre}
                {c.fecha && <span className="ml-2 text-xs text-slate-500">({c.fecha.slice(0, 10)})</span>}
              </span>
              <button
                disabled={p.estado === "habilitado" || p.estado === "revocado"}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                {c.completado ? "Desmarcar" : "Marcar completado"}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <h2 className="mt-10 text-xl font-semibold">Historial reciente</h2>
      {historial.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600">Sin cambios registrados.</p>
      ) : (
        <ul className="mt-3 space-y-1 text-sm text-slate-700">
          {historial.map((h) => {
            const [tipo, ...resto] = h.accion.split(":");
            return (
              <li key={h.id}>
                <span className="text-slate-500">{h.fecha.slice(0, 16).replace("T", " ")}</span>{" "}
                {tipo === "marcar_curso" ? "Marcó" : "Desmarcó"} «{resto.join(":")}»
                {h.usuario && <span className="text-slate-500"> · {h.usuario}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
