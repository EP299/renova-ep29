"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { actualizarParametro } from "@/lib/dominio/parametros";

// Server action: solo admin (RNF-05). La validación y la auditoría viven en el dominio.
export async function guardarParametro(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const clave = String(formData.get("clave") ?? "");
  const valor = String(formData.get("valor") ?? "");
  const r = await actualizarParametro(db(), clave, valor, u.id);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/admin/parametros");
  revalidatePath("/admin/auditoria");
}
