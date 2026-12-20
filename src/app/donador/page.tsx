import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import Acciones from "@/components/Acciones";
import { ACCIONES_DONADOR } from "@/lib/acciones";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth/session";
import { textoCop } from "@/lib/cop";
import { proyectosDelDonador } from "@/lib/dominio/aportes";
import Portada from "./Portada";
import Cargando from "@/components/Cargando";

const monto = (n: number, m: string) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${m}`;

const cop = (usdc: number, tasa: number | null) => {
  const t = textoCop(usdc, tasa);
  return t ? <span className="text-slate-500"> ({t})</span> : null;
};

async function Contenido() {
  await connection();
  const u = await requireRole("donador");
  const proyectos = await proyectosDelDonador(db(), u.id);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <Link href="/" className="text-sm text-emerald-700 hover:underline">← Inicio</Link>
      <h1 className="mt-4 text-3xl font-bold">Hola, {u.nombre}</h1>
      <p className="mt-2 text-slate-600">Los proyectos que apoyas. Entra a cada uno para ver en qué se usó tu aporte.</p>

      {proyectos.length === 0 ? (
        <p className="mt-8 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">Aún no tienes aportes confirmados.</p>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {proyectos.map((p) => (
            <li key={p.id}>
              <Link href={`/donador/proyectos/${p.id}`} className="block overflow-hidden rounded-xl border border-slate-200 transition hover:shadow-md">
                <Portada titulo={p.titulo} linea={p.linea} />
                <div className="p-4">
                  <h2 className="font-semibold">{p.titulo}</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Aportaste <span className="font-medium text-emerald-700">{monto(p.aportado, "USDC")}</span>{cop(p.aportado, p.tasa)} · meta {monto(p.meta, p.moneda)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Acciones acciones={ACCIONES_DONADOR} />
    </main>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}
