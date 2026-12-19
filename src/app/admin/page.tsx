import { Suspense } from "react";
import Pendiente from "@/components/Pendiente";
import { requireRole } from "@/lib/auth/session";
import { ROLES } from "@/lib/roles";

async function Contenido() {
  const u = await requireRole("admin");
  return <Pendiente titulo={`Hola, ${u.nombre}`} detalle={ROLES.admin.detalle} />;
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Contenido />
    </Suspense>
  );
}
