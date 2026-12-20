import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth/session";
import { montoFondeado, type Ejecutor } from "@/lib/dominio/campanas";
import { cop } from "@/app/grupo/campanas/comun";
import Cargando from "@/components/Cargando";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  // Sin datos de contacto: solo nombre de la organización y su wallet pública (para verificar el sello).
  const c = (await db().query(
    `SELECT c.id, c.titulo, c.descripcion, c.estado, c.meta, c.presupuesto, c.plazo_financiacion,
            g.id AS grupo_id, g.nombre_organizacion, g.estado_habilitacion, u.wallet
     FROM campana c JOIN grupo g ON g.id = c.grupo_id JOIN usuario u ON u.id = g.usuario_id
     WHERE c.id = $1 AND c.estado IN ('publicada','en_ejecucion','completada')`, [id],
  )).rows[0];
  if (!c) notFound();
  const ent = (await db().query("SELECT descripcion FROM entregable WHERE campana_id=$1 ORDER BY id", [id])).rows;
  const hit = (await db().query("SELECT orden, descripcion, monto FROM hito WHERE campana_id=$1 ORDER BY orden", [id])).rows;
  const fondeado = await montoFondeado(db() as unknown as Ejecutor, id);
  const sesion = await getSession();
  const pct = Math.min(100, Math.round((fondeado / Number(c.presupuesto)) * 100));
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Link href="/campanas" className="text-sm text-emerald-700 underline">← Todas las campañas</Link>
      <div className="mt-2 flex items-center gap-3">
        <h1 className="text-3xl font-bold">{c.titulo}</h1>
        {c.estado === "en_ejecucion" && <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800">En ejecución</span>}
      </div>
      <p className="mt-1 text-slate-600">
        <Link href={`/organizaciones/${c.grupo_id}`} className="underline">{c.nombre_organizacion}</Link>
        {c.estado_habilitacion === "habilitado" && <> · <Link href={`/verificar?wallet=${encodeURIComponent(c.wallet)}`} className="text-emerald-700 underline">Verificar Sello Renova</Link></>}
      </p>
      <p className="mt-4 whitespace-pre-wrap">{c.descripcion}</p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">Meta</dt><dd>{Number(c.meta).toLocaleString("es-CO")}</dd>
        <dt className="text-slate-500">Presupuesto</dt><dd>{cop(c.presupuesto)}</dd>
        {c.plazo_financiacion && <><dt className="text-slate-500">Plazo de financiación</dt><dd>{new Date(c.plazo_financiacion).toLocaleDateString("es-CO")}</dd></>}
      </dl>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-xs text-slate-500">{cop(fondeado)} de {cop(c.presupuesto)} ({pct}%)</p>
      <h2 className="mt-6 text-lg font-semibold">Entregables</h2>
      <ul className="list-disc pl-5 text-sm">{ent.map((e, i) => <li key={i}>{e.descripcion}</li>)}</ul>
      <h2 className="mt-6 text-lg font-semibold">Hitos</h2>
      <ol className="list-decimal pl-5 text-sm">{hit.map((h) => <li key={h.orden}>{h.descripcion}: {cop(h.monto)}</li>)}</ol>
      <Link href={`/campanas/${c.id}/transparencia`} className="mt-6 inline-block text-emerald-700 underline">Ver transparencia: recibido, liberado y evidencias</Link>
      {c.estado === "publicada" && (
        <p className="mt-8 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
          Si esta campaña se cancela o no alcanza su meta, los fondos que no se hayan liberado no se devuelven: pasan al Fondo de Reciclando Sonrisas para financiar otras campañas.
        </p>
      )}
      {c.estado === "publicada" && (
        <Link href={sesion ? `/donador/donar/${c.id}` : "/ingresar"} className="mt-8 inline-block rounded-lg bg-emerald-700 px-5 py-2.5 font-medium text-white hover:bg-emerald-800">Donar</Link>
      )}
      {(c.estado === "publicada" || c.estado === "en_ejecucion") && (
        <Link href={sesion ? `/donador/especie/nueva?campana=${c.id}` : "/ingresar"} className="mt-8 ml-3 inline-block rounded-lg border border-emerald-700 px-5 py-2.5 font-medium text-emerald-800 hover:bg-emerald-50">Donar en especie</Link>
      )}
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<Cargando />}><Contenido params={params} /></Suspense>;
}
