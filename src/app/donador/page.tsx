import { Suspense } from "react";
import Pendiente from "@/components/Pendiente";
import Acciones from "@/components/Acciones";
import { ACCIONES_DONADOR } from "@/lib/acciones";
import { requireRole } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";

async function Contenido() {
  const u = await requireRole("donador");
  return (
    <>
      <Pendiente aviso={false} titulo={`Hola, ${u.nombre}`} detalle={ROLES.donador.detalle} />
      <Acciones acciones={ACCIONES_DONADOR} />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Contenido />
    </Suspense>
  );
}
