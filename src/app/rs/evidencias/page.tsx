import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { urlLectura } from "@/lib/storage";
import { cop } from "@/app/grupo/campanas/comun";
import LiberarHito from "@/components/escrow/LiberarHito";
import AccionesEvidencia from "./AccionesEvidencia";
import Cargando from "@/components/Cargando";

async function Contenido() {
  await connection();
  await requireRole("rs");
  const hitos = (await db().query(
    `SELECT h.id, h.orden, h.descripcion, h.monto, c.titulo, g.nombre_organizacion
       FROM hito h JOIN campana c ON c.id = h.campana_id JOIN grupo g ON g.id = c.grupo_id
      WHERE h.estado = 'evidencia_enviada' ORDER BY c.titulo, h.orden`,
  )).rows;
  const evs = hitos.length
    ? (await db().query(
        "SELECT id, hito_id, archivo_key, sha256, descripcion, fecha FROM evidencia WHERE estado = 'enviada' AND hito_id = ANY($1::uuid[]) ORDER BY fecha",
        [hitos.map((h) => h.id)],
      )).rows
    : [];
  const porLiberar = (await db().query(
    `SELECT h.id, h.orden, h.descripcion, h.monto, c.titulo, g.nombre_organizacion
       FROM hito h JOIN campana c ON c.id = h.campana_id JOIN grupo g ON g.id = c.grupo_id
      WHERE h.estado = 'aprobado' AND c.estado = 'en_ejecucion' AND c.escrow_id IS NOT NULL
      ORDER BY c.titulo, h.orden`,
  )).rows;
  const urls = new Map<string, string>();
  await Promise.all(evs.map(async (e) => {
    try { urls.set(e.id, await urlLectura(e.archivo_key)); } catch { /* almacenamiento no disponible */ }
  }));

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Revisión de evidencias</h1>
      <p className="mt-2 text-sm text-slate-600">Verifica que las fotos no muestren rostros identificables de menores ni datos personales antes de aprobar.</p>
      {hitos.length === 0 && <p className="mt-6 text-slate-600">No hay evidencias pendientes de revisión.</p>}
      <ul className="mt-6 space-y-6">
        {hitos.map((h) => (
          <li key={h.id} className="rounded-xl border border-slate-200 p-5">
            <p className="font-semibold">{h.titulo} · Hito {h.orden}: {h.descripcion}</p>
            <p className="text-sm text-slate-500">{h.nombre_organizacion} · {cop(h.monto)}</p>
            <ul className="mt-4 space-y-3">
              {evs.filter((e) => e.hito_id === h.id).map((e) => {
                const url = urls.get(e.id);
                const pdf = e.archivo_key.endsWith(".pdf");
                return (
                  <li key={e.id} className="flex gap-3 text-sm">
                    {url && !pdf ? (
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="Evidencia" className="h-24 w-24 rounded-lg border object-cover" />
                      </a>
                    ) : (
                      <div className="flex h-24 w-24 items-center justify-center rounded-lg border bg-slate-50 text-xs text-slate-500">{pdf ? "PDF" : "Sin vista"}</div>
                    )}
                    <div>
                      <p>{e.descripcion}</p>
                      <p className="text-xs text-slate-500">{new Date(e.fecha).toLocaleString("es-CO")}</p>
                      <p className="break-all text-xs text-slate-600">SHA-256: {e.sha256}</p>
                      {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-emerald-700 hover:underline">Abrir archivo</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
            <AccionesEvidencia hitoId={h.id} />
          </li>
        ))}
      </ul>
      {porLiberar.length > 0 && (
        <section className="mt-10">
          <h2 className="text-2xl font-bold">Hitos aprobados: liberar fondos</h2>
          <p className="mt-2 text-sm text-slate-600">El grupo debe haber marcado el hito como completado en el escrow. Se piden dos firmas en tu wallet.</p>
          <ul className="mt-4 space-y-4">
            {porLiberar.map((h) => (
              <li key={h.id} className="rounded-xl border border-slate-200 p-5">
                <p className="font-semibold">{h.titulo} · Hito {h.orden}: {h.descripcion}</p>
                <p className="text-sm text-slate-500">{h.nombre_organizacion} · {cop(h.monto)}</p>
                <LiberarHito hitoId={h.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
