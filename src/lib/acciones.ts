import type { Accion } from "@/components/Acciones";

export const ACCIONES_GRUPO: Accion[] = [
  { href: "/grupo/progreso", titulo: "Mi fortalecimiento", detalle: "Cursos completados y estado de habilitación" },
  { href: "/grupo/sello", titulo: "Mi Sello Renova", detalle: "Activar el sello y ver el certificado" },
  { href: "/grupo/campanas", titulo: "Mis campañas", detalle: "Crear, editar y enviar a revisión" },
];

export const ACCIONES_RS: Accion[] = [
  { href: "/rs/cursos", titulo: "Cursos de fortalecimiento", detalle: "Marcar los cursos completados por cada grupo" },
  { href: "/rs/habilitacion", titulo: "Habilitación", detalle: "Aprobar grupos y emitir el Sello Renova" },
  { href: "/rs/campanas", titulo: "Campañas", detalle: "Revisar, aprobar o devolver campañas" },
];
