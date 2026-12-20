import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { datosConstancia } from "@/lib/dominio/especie";
import { urlTx } from "@/lib/explorer";
import BotonImprimir from "@/components/especie/BotonImprimir";
import Cargando from "@/components/Cargando";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fecha = (d: Date | null) => (d ? new Date(d).toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "long", year: "numeric" }) : "—");
const cop = (n: number | null) => (n == null ? "—" : `${n.toLocaleString("es-CO")} COP`);

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const u = await requireRole("donador", "rs");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  // El donador solo ve la suya; RS (y admin) puede emitirla para cualquiera.
  const c = await datosConstancia(db(), id, u.rol === "donador" ? u.id : undefined);
  if (!c) notFound();
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={u.rol === "donador" ? "/donador/especie" : "/rs/especie"} className="text-sm text-emerald-700 hover:underline">← Volver</Link>
        <BotonImprimir />
      </div>
      <article className="mt-6 rounded-xl border border-slate-300 p-8 print:mt-0 print:border-0 print:p-0">
        <p className="text-sm font-semibold text-emerald-700">Renova · Reciclando Sonrisas</p>
        <h1 className="mt-1 text-2xl font-bold">Constancia de donación en especie</h1>
        <p className="mt-4 text-sm text-slate-700">
          Se deja constancia de que <strong>{c.donador}</strong> donó a la campaña <strong>{c.campana}</strong> ({c.organizacion}) lo siguiente, y de que la entrega fue confirmada por el grupo y aceptada por Reciclando Sonrisas.
        </p>
        <dl className="mt-6 space-y-2 text-sm">
          <div><dt className="inline font-medium">Descripción: </dt><dd className="inline">{c.descripcion}{c.categoria ? ` (${c.categoria})` : ""}</dd></div>
          <div><dt className="inline font-medium">Cantidad: </dt><dd className="inline">{c.cantidad}</dd></div>
          <div><dt className="inline font-medium">Valor estimado por el donador: </dt><dd className="inline">{cop(c.valorEstimado)}</dd></div>
          <div><dt className="inline font-medium">Valor validado por RS: </dt><dd className="inline">{cop(c.valorValidado)}</dd></div>
          <div><dt className="inline font-medium">Municipio: </dt><dd className="inline">{c.municipio ?? "—"}</dd></div>
          <div><dt className="inline font-medium">Registrada: </dt><dd className="inline">{fecha(c.registradaEn)}</dd></div>
          <div><dt className="inline font-medium">Entregada: </dt><dd className="inline">{fecha(c.entregadaEn)}</dd></div>
        </dl>
        {c.anclas.length > 0 && (
          <div className="mt-6 text-sm">
            <p className="font-medium">Registro en la cadena (Stellar testnet)</p>
            <ul className="mt-1 space-y-1 text-xs">
              {c.anclas.map((a) => (
                <li key={a.paso}>Ancla de {a.paso === "validacion" ? "validación" : "entrega"}: <a className="break-all font-mono text-emerald-700 underline" href={urlTx(a.txHash)} target="_blank" rel="noopener noreferrer">{a.txHash}</a></li>
              ))}
            </ul>
          </div>
        )}
        <p className="mt-8 rounded-lg bg-slate-50 p-4 text-xs text-slate-600 print:border print:border-slate-300">
          Esta constancia <strong>no es un recibo tributario</strong> ni un certificado de donación deducible de impuestos. El valor en especie es una estimación y no se suma a los aportes en USDC.
        </p>
      </article>
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<Cargando />}><Contenido params={params} /></Suspense>;
}
