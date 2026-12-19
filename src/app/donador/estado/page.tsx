import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { ETIQUETA_VERIFICACION, donadorDeUsuario } from "@/lib/dominio/donadores";

export default function Page() {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16"><h1 className="text-3xl font-bold">Estado de verificación</h1></main>}>
      <Contenido />
    </Suspense>
  );
}

const MENSAJE = {
  pendiente: "Tu cuenta está en revisión. No podrás donar hasta que sea verificada.",
  verificado: "Tu cuenta está verificada. Ya puedes donar.",
  rechazado: "Tu verificación fue rechazada. No puedes donar con esta cuenta; contacta a la fundación.",
} as const;

async function Contenido() {
  await connection();
  const u = await requireRole("donador");
  const d = await donadorDeUsuario(db(), u.id);
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-16">
      <h1 className="text-3xl font-bold">Estado de verificación</h1>
      <p className="mt-2 text-slate-600">
        La verificación la realiza la fundación Reciclando Sonrisas antes de aceptar donaciones.
      </p>
      {d ? (
        <div className="mt-6 rounded-lg border border-slate-200 p-4">
          <p className="text-sm text-slate-500">{d.nombre}</p>
          <p className="mt-1 text-xl font-semibold">{ETIQUETA_VERIFICACION[d.estado]}</p>
          <p className="mt-2 text-slate-700">{MENSAJE[d.estado]}</p>
          {d.estado === "verificado" && (
            <Link href="/donador" className="mt-3 inline-block text-emerald-700 underline">Volver al panel</Link>
          )}
        </div>
      ) : (
        <p className="mt-6 text-slate-600">No encontramos un perfil de donador asociado a tu cuenta.</p>
      )}
    </main>
  );
}
