import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { db } from "@/lib/db";
import { perfilOrganizacion } from "@/lib/dominio/perfil";
import { transparenciaCampana } from "@/lib/dominio/transparencia";
import Cargando from "@/components/Cargando";

const usdc = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 2 })} USDC`;
const ETIQUETA: Record<string, string> = { publicada: "Recibiendo aportes", en_ejecucion: "En ejecución", completada: "Completada" };

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const p = await perfilOrganizacion(db(), id);
  if (!p) notFound();
  // Mismos totales que la página de transparencia de cada campaña.
  const trans = (await Promise.all(p.campanas.map((c) => transparenciaCampana(db(), c.id)))).filter((t) => t != null);
  const recibido = trans.reduce((s, t) => s + t.recibido, 0);
  const liberables = trans.filter((t) => t.liberado != null);
  const liberado = liberables.reduce((s, t) => s + (t.liberado ?? 0), 0);
  const sello = p.habilitacion === "habilitado";

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Link href="/campanas" className="text-sm text-emerald-700 underline">← Todas las campañas</Link>
      <h1 className="mt-2 text-3xl font-bold">{p.nombre}</h1>
      <p className="mt-1 text-slate-600">
        {sello ? (
          <>Organización con Sello Renova · <Link href={`/verificar?wallet=${encodeURIComponent(p.wallet)}`} className="text-emerald-700 underline">Verificar el sello en la red</Link></>
        ) : p.habilitacion === "revocado" ? (
          "El Sello Renova de esta organización fue revocado."
        ) : (
          "Esta organización todavía no tiene un Sello Renova vigente."
        )}
      </p>

      <h2 className="mt-8 text-lg font-semibold">Impacto verificable</h2>
      <dl className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 p-3"><dt className="text-slate-500">Recibido</dt><dd className="mt-1 text-lg font-semibold">{usdc(recibido)}</dd></div>
        <div className="rounded-lg border border-slate-200 p-3"><dt className="text-slate-500">Liberado</dt><dd className="mt-1 text-lg font-semibold">{liberables.length > 0 ? usdc(liberado) : "—"}</dd></div>
        <div className="rounded-lg border border-slate-200 p-3"><dt className="text-slate-500">Evidencias aprobadas</dt><dd className="mt-1 text-lg font-semibold">{p.evidenciasAprobadas}</dd></div>
        <div className="rounded-lg border border-slate-200 p-3"><dt className="text-slate-500">Donaciones en especie entregadas</dt><dd className="mt-1 text-lg font-semibold">{p.donacionesEnEspecieEntregadas}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-slate-500">
        Cifras tomadas de las campañas públicas de la organización; cada una se puede auditar en su página de transparencia con sus hashes de transacción. Las donaciones en especie se cuentan, no se suman a los USDC.
      </p>

      <h2 className="mt-8 text-lg font-semibold">Campañas</h2>
      <ul className="mt-2 space-y-2">
        {p.campanas.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-sm">
            <Link href={`/campanas/${c.id}`} className="font-medium text-emerald-700 underline">{c.titulo}</Link>
            <span className="flex items-center gap-3">
              <span className="text-slate-500">{ETIQUETA[c.estado] ?? c.estado}</span>
              <Link href={`/campanas/${c.id}/transparencia`} className="text-slate-600 underline">Transparencia</Link>
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido params={params} />
    </Suspense>
  );
}
