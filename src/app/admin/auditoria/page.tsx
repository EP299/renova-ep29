import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { listarAuditoria } from "@/lib/dominio/admin";
import TablaAuditoria from "@/components/TablaAuditoria";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Auditoría</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  await connection();
  await requireRole("admin");
  const filas = await listarAuditoria(db(), 100);
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Auditoría</h1>
      <p className="mt-2 text-slate-600">Últimas 100 acciones registradas.</p>
      <TablaAuditoria filas={filas} />
    </main>
  );
}
