import { Suspense } from "react";
import Pendiente from "@/components/Pendiente";
import Acciones from "@/components/Acciones";
import { ACCIONES_ADMIN_PROPIAS, ACCIONES_RS } from "@/lib/acciones";
import { requireRole } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";
import Cargando from "@/components/Cargando";

async function Contenido() {
  const u = await requireRole("admin");
  return (
    <>
      <Pendiente aviso={false} titulo={`Hola, ${u.nombre}`} detalle={ROLES.admin.detalle} />
      <Acciones acciones={ACCIONES_ADMIN_PROPIAS} encabezado="Administración" />
      <Acciones acciones={ACCIONES_RS} encabezado="Operación de Reciclando Sonrisas" detalle="El administrador también puede operar estas secciones." />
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
