export const ROLES = {
  grupo: { path: "/grupo", titulo: "Grupo beneficiario", detalle: "Cursos, Sello Renova, campañas y evidencias" },
  rs: { path: "/rs", titulo: "Reciclando Sonrisas", detalle: "Habilitación, campañas, hitos y seguimiento" },
  donador: { path: "/donador", titulo: "Donador", detalle: "Donar y ver en qué se usó tu aporte" },
  admin: { path: "/admin", titulo: "Administración", detalle: "Usuarios, roles y parámetros" },
} as const;

export type Rol = keyof typeof ROLES;
