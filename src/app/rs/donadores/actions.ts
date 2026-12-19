"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cambiarVerificacion } from "@/lib/dominio/donadores";

// Server actions: cada mutación verifica el rol en el servidor (RNF-05).
export async function verificarDonador(formData: FormData): Promise<void> {
  const u = await requireRole("rs");
  const r = await cambiarVerificacion(db(), String(formData.get("donadorId") ?? ""), "verificado", u.id);
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/rs/donadores");
  revalidatePath("/donador/estado");
}

export async function rechazarDonador(formData: FormData): Promise<void> {
  const u = await requireRole("rs");
  const r = await cambiarVerificacion(
    db(),
    String(formData.get("donadorId") ?? ""),
    "rechazado",
    u.id,
    String(formData.get("comentario") ?? ""),
  );
  if (!r.ok) throw new Error(r.error);
  revalidatePath("/rs/donadores");
  revalidatePath("/donador/estado");
}
