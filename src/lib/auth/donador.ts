import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { puedeDonar } from "@/lib/dominio/donadores";

// Para la página de donación: exige rol donador y verificación aprobada por RS.
export async function exigirDonadorVerificado() {
  const u = await requireRole("donador");
  if (!(await puedeDonar(db(), u.id))) redirect("/donador/estado");
  return u;
}
