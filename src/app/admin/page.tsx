import { Suspense } from "react";
import Pendiente from "@/components/Pendiente";
import Acciones from "@/components/Acciones";
import { ACCIONES_ADMIN } from "@/lib/acciones";
import { requireRole } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";
import Cargando from "@/components/Cargando";

async function Contenido() {
  const u = await requireRole("admin");
  return (
    <>
      <Pendiente aviso={false} titulo={`Hola, ${u.nombre}`} detalle={ROLES.admin.detalle} />
      <Acciones acciones={ACCIONES_ADMIN} />
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Cargando />}>
      <Contenido />
    </Suspense>
  );
}
