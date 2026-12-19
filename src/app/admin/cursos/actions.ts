"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { cambiarActivoCurso, crearCurso, renombrarCurso } from "@/lib/dominio/cursos";

// Server actions: el rol admin se verifica en el servidor (RNF-05).
function refrescar() {
  revalidatePath("/admin/cursos");
  revalidatePath("/admin/auditoria");
  revalidatePath("/rs/cursos", "layout");
  revalidatePath("/grupo/progreso");
}

export async function crear(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const r = await crearCurso(db(), u.id, String(formData.get("nombre") ?? ""));
  if (!r.ok) throw new Error(r.error);
  refrescar();
}

export async function renombrar(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const r = await renombrarCurso(db(), u.id, String(formData.get("cursoId") ?? ""), String(formData.get("nombre") ?? ""));
  if (!r.ok) throw new Error(r.error);
  refrescar();
}

export async function alternarActivoCurso(formData: FormData): Promise<void> {
  const u = await requireRole("admin");
  const r = await cambiarActivoCurso(db(), u.id, String(formData.get("cursoId") ?? ""), formData.get("activo") === "true");
  if (!r.ok) throw new Error(r.error);
  refrescar();
}
