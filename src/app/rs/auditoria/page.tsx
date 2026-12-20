import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ENTIDADES_SOLO_ADMIN, listarAuditoria } from "@/lib/dominio/admin";
import TablaAuditoria from "@/components/TablaAuditoria";
import Cargando from "@/components/Cargando";

async function Contenido() {
  await connection();
  await requireRole("rs");
  const filas = await listarAuditoria(db(), 100, { excluirEntidades: ENTIDADES_SOLO_ADMIN });
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Historial de aprobaciones</h1>
      <p className="mt-2 text-slate-600">Quién aprobó, rechazó o emitió qué, y cuándo (cursos, habilitación, campañas, evidencias, donadores, certificados y donaciones en especie). Últimas 100 acciones.</p>
      <TablaAuditoria filas={filas} />
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
