export const ROLES = {
  grupo: { path: "/grupo", titulo: "Grupo beneficiario", detalle: "Cursos, Sello Renova, campañas y evidencias" },
  rs: { path: "/rs", titulo: "Reciclando Sonrisas", detalle: "Habilitación, campañas, hitos y seguimiento" },
  donador: { path: "/donador", titulo: "Donador", detalle: "Donar y ver en qué se usó tu aporte" },
  admin: { path: "/admin", titulo: "Administración", detalle: "Usuarios, roles y parámetros" },
} as const;

export type Rol = keyof typeof ROLES;

export type EnlaceNav = { href: string; label: string };
/** Un enlace suelto o una sección con submenú (#84, Fase 2). */
export type GrupoNav = { label: string; hijos: EnlaceNav[] };
export type ItemNav = EnlaceNav | GrupoNav;

/** Navegación propia de cada rol (encabezado). El primer enlace es el panel y solo se marca activo en su ruta exacta. */
export const NAV_ROL: Record<Rol, ItemNav[]> = {
  grupo: [
    { href: "/grupo", label: "Panel" },
    { href: "/grupo/progreso", label: "Mi progreso" },
    { href: "/grupo/sello", label: "Mi sello" },
    { href: "/grupo/campanas", label: "Mis campañas" },
    { href: "/grupo/perfil", label: "Mi perfil" },
    { href: "/grupo/especie", label: "En especie" },
  ],
  rs: [
    { href: "/rs", label: "Panel" },
    {
      label: "Habilitación",
      hijos: [
        { href: "/rs/seguimiento", label: "Seguimiento" },
        { href: "/rs/cursos", label: "Cursos" },
        { href: "/rs/habilitacion", label: "Habilitación" },
      ],
    },
    {
      label: "Campañas",
      hijos: [
        { href: "/rs/campanas", label: "Campañas" },
        { href: "/rs/evidencias", label: "Evidencias" },
      ],
    },
    {
      label: "Donaciones",
      hijos: [
        { href: "/rs/donadores", label: "Donadores" },
        { href: "/rs/certificados", label: "Certificados" },
        { href: "/rs/especie", label: "En especie" },
      ],
    },
    { href: "/rs/auditoria", label: "Historial" },
  ],
  donador: [
    { href: "/donador", label: "Mis proyectos" },
    { href: "/donador/estado", label: "Verificación" },
    { href: "/donador/certificados", label: "Certificados" },
    { href: "/donador/especie", label: "En especie" },
    { href: "/campanas", label: "Apoyar campañas" },
  ],
  admin: [
    { href: "/admin", label: "Panel" },
    { href: "/admin/usuarios", label: "Usuarios" },
    { href: "/admin/cursos", label: "Cursos" },
    { href: "/admin/parametros", label: "Parámetros" },
    { href: "/admin/auditoria", label: "Auditoría" },
  ],
};

export const NAV_PUBLICA: ItemNav[] = [
  { href: "/campanas", label: "Campañas" },
  { href: "/verificar", label: "Verificar sello" },
];
