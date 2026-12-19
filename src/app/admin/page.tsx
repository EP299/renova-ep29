import Pendiente from "@/components/Pendiente";
import { ROLES } from "@/lib/roles";

export default function Page() {
  return <Pendiente titulo={ROLES.admin.titulo} detalle={ROLES.admin.detalle} />;
}
