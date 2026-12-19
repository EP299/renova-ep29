"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { marcarCurso } from "@/lib/dominio/cursos";

// Server action: cada mutación verifica el rol en el servidor (RNF-05).
export async function alternarCurso(formData: FormData): Promise<void> {
  const u = await requireRole("rs");
  const grupoId = String(formData.get("grupoId") ?? "");
  const cursoId = String(formData.get("cursoId") ?? "");
  const completado = formData.get("completado") === "true";
  const r = await marcarCurso(db(), grupoId, cursoId, u.id, completado);
  if (!r.ok) throw new Error(r.error);
  revalidatePath(`/rs/cursos/${grupoId}`);
  revalidatePath("/rs/cursos");
  revalidatePath("/grupo/progreso");
}
