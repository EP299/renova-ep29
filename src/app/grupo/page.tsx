import Pendiente from "@/components/Pendiente";
import { ROLES } from "@/lib/roles";

export default function Page() {
  return <Pendiente titulo={ROLES.grupo.titulo} detalle={ROLES.grupo.detalle} />;
}
