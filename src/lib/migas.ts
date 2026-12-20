/** Migas de pan (#84): se arman desde la URL con esta tabla; los ids (uuid) se escriben como [id]. */
export type Miga = { label: string; href: string | null };

// Ruta con [id] → etiqueta. Si la ruta no es una página, la miga se muestra sin enlace.
const ETIQUETAS: Record<string, string> = {
  "/campanas": "Campañas",
  "/campanas/[id]": "Campaña",
  "/campanas/[id]/transparencia": "Transparencia",
  "/organizaciones": "Organizaciones",
  "/organizaciones/[id]": "Organización",
  "/verificar": "Verificar sello",
  "/ingresar": "Ingresar",
  "/registro": "Registro",
  "/grupo": "Panel del grupo",
  "/grupo/progreso": "Mi progreso",
  "/grupo/sello": "Mi sello",
  "/grupo/campanas": "Mis campañas",
  "/grupo/campanas/nueva": "Nueva campaña",
  "/grupo/campanas/[id]": "Campaña",
  "/grupo/campanas/[id]/evidencias": "Evidencias",
  "/grupo/perfil": "Mi perfil",
  "/grupo/especie": "En especie",
  "/rs": "Panel de RS",
  "/rs/seguimiento": "Seguimiento",
  "/rs/cursos": "Cursos",
  "/rs/cursos/[id]": "Grupo",
  "/rs/habilitacion": "Habilitación",
  "/rs/campanas": "Campañas",
  "/rs/campanas/[id]": "Revisión",
  "/rs/evidencias": "Evidencias",
  "/rs/certificados": "Certificados",
  "/rs/especie": "En especie",
  "/rs/donadores": "Donadores",
  "/rs/auditoria": "Auditoría",
  "/donador": "Panel del donador",
  "/donador/certificados": "Certificados",
  "/donador/certificados/[id]": "Certificado",
  "/donador/donar": "Donar",
  "/donador/donar/[id]": "Aportar",
  "/donador/especie": "En especie",
  "/donador/especie/nueva": "Nueva donación",
  "/donador/especie/[id]": "Donación",
  "/donador/especie/[id]/constancia": "Constancia",
  "/donador/estado": "Estado",
  "/donador/proyectos": "Proyectos",
  "/donador/proyectos/[id]": "Proyecto",
  "/admin": "Panel de administración",
  "/admin/auditoria": "Auditoría",
  "/admin/cursos": "Cursos",
  "/admin/parametros": "Parámetros",
  "/admin/usuarios": "Usuarios",
};

// Rutas que existen como página. El resto de niveles intermedios se muestran como texto.
const PAGINAS = new Set([
  "/campanas", "/campanas/[id]", "/campanas/[id]/transparencia", "/organizaciones/[id]", "/verificar", "/ingresar", "/registro",
  "/grupo", "/grupo/progreso", "/grupo/sello", "/grupo/campanas", "/grupo/campanas/nueva", "/grupo/campanas/[id]",
  "/grupo/campanas/[id]/evidencias", "/grupo/perfil", "/grupo/especie",
  "/rs", "/rs/seguimiento", "/rs/cursos", "/rs/cursos/[id]", "/rs/habilitacion", "/rs/campanas", "/rs/campanas/[id]",
  "/rs/evidencias", "/rs/certificados", "/rs/especie", "/rs/donadores", "/rs/auditoria",
  "/donador", "/donador/certificados", "/donador/certificados/[id]", "/donador/donar/[id]", "/donador/especie",
  "/donador/especie/nueva", "/donador/especie/[id]/constancia", "/donador/estado", "/donador/proyectos/[id]",
  "/admin", "/admin/auditoria", "/admin/cursos", "/admin/parametros", "/admin/usuarios",
]);

const ES_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Paneles y pantallas de entrada: no llevan migas. */
const SIN_MIGAS = new Set(["/", "/ingresar", "/registro", "/grupo", "/rs", "/donador", "/admin"]);

/** Migas de una ruta, sin la portada; vacío si la pantalla no las necesita. */
export function construirMigas(ruta: string): Miga[] {
  const limpia = ruta.replace(/\/+$/, "") || "/";
  if (SIN_MIGAS.has(limpia)) return [];
  const reales = limpia.split("/").filter(Boolean);
  const plantilla = reales.map((s) => (ES_ID.test(s) ? "[id]" : s));
  // Dentro de un panel de rol, la ruta empieza en el panel (no en la portada pública)
  const enPanel = ["grupo", "rs", "donador", "admin"].includes(reales[0]);
  const migas: Miga[] = enPanel ? [] : [{ label: "Inicio", href: "/" }];
  for (let i = 1; i <= reales.length; i++) {
    const clave = "/" + plantilla.slice(0, i).join("/");
    const etiqueta = ETIQUETAS[clave];
    if (!etiqueta) continue; // ruta desconocida: no se inventa una miga
    const esActual = i === reales.length;
    const href = esActual ? null : PAGINAS.has(clave) ? "/" + reales.slice(0, i).join("/") : null;
    // Los paneles de cada rol ya están en el nivel superior de su sección
    migas.push({ label: etiqueta, href });
  }
  return migas.length > 1 ? migas : [];
}

/** Destino del botón "Volver": el último nivel anterior que sea una página. */
export function destinoVolver(migas: Miga[]): Miga | null {
  for (let i = migas.length - 2; i >= 0; i--) if (migas[i].href) return migas[i];
  return null;
}
