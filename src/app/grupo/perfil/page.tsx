import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import Cargando from "@/components/Cargando";
import SubirImagen from "@/components/SubirImagen";
import FormularioPerfil from "./FormularioPerfil";

async function Contenido() {
  await connection();
  const u = await requireRole("grupo");
  const g = (await db().query(
    "SELECT id, nombre_organizacion, motivo, actividades, foto_id FROM grupo WHERE usuario_id = $1", [u.id],
  )).rows[0];
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <h1 className="text-3xl font-bold">Mi perfil público</h1>
      <p className="mt-2 text-slate-600">
        Así te conocen los donadores: tu foto, por qué lo haces y qué haces. Se ve junto a tus campañas en la página de {g?.nombre_organizacion ?? "tu organización"}.
      </p>
      {g && (
        <p className="mt-2 text-sm">
          <Link href={`/organizaciones/${g.id}`} className="text-emerald-700 underline">Ver mi perfil público</Link>
          <span className="text-slate-600"> (aparece cuando tengas una campaña publicada)</span>
        </p>
      )}
      <div className="mt-8 space-y-8">
        <SubirImagen destino="perfil" actualId={g?.foto_id} etiqueta="Foto de la organización" ayuda="JPG, PNG o WebP. Se reduce automáticamente." />
        <FormularioPerfil motivo={g?.motivo ?? ""} actividades={g?.actividades ?? ""} />
      </div>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={<Cargando />}><Contenido /></Suspense>;
}
