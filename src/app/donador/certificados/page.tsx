import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { aportesDelDonadorSinCertificado, certificadosDelDonador } from "@/lib/dominio/certificados";
import Cargando from "@/components/Cargando";

const usdc = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 7 })} USDC`;

async function Contenido() {
  await connection();
  const u = await requireRole("donador");
  const [certs, pendientes] = await Promise.all([certificadosDelDonador(db(), u.id), aportesDelDonadorSinCertificado(db(), u.id)]);
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Link href="/donador" className="text-sm text-emerald-700 underline">← Mis proyectos</Link>
      <h1 className="mt-2 text-3xl font-bold">Mis certificados</h1>
      <p className="mt-2 text-sm text-slate-600">Reciclando Sonrisas emite un certificado por cada aporte confirmado. Puedes descargarlo en PDF.</p>
      {certs.length === 0 && pendientes.length === 0 && <p className="mt-6 text-slate-600">Aún no tienes aportes confirmados.</p>}
      <ul className="mt-6 space-y-3">
        {certs.map((c) => (
          <li key={c.aporteId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4">
            <span className="text-sm"><strong>{c.campana}</strong> · {usdc(c.monto)} · {new Date(c.fechaAporte).toLocaleDateString("es-CO")}</span>
            <Link href={`/donador/certificados/${c.aporteId}`} className="text-sm font-medium text-emerald-700 underline">Ver y descargar</Link>
          </li>
        ))}
        {pendientes.map((p) => (
          <li key={p.aporteId} className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
            <strong>{p.campana}</strong> · {usdc(p.monto)} · {new Date(p.fecha).toLocaleDateString("es-CO")} — certificado pendiente de emisión por RS
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
