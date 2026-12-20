import type { Accion } from "@/components/Acciones";

export const ACCIONES_GRUPO: Accion[] = [
  { href: "/grupo/progreso", titulo: "Mi fortalecimiento", detalle: "Cursos completados y estado de habilitación" },
  { href: "/grupo/sello", titulo: "Mi Sello Renova", detalle: "Activar el sello y ver el certificado" },
  { href: "/grupo/campanas", titulo: "Mis campañas", detalle: "Crear, editar y enviar a revisión" },
  { href: "/grupo/perfil", titulo: "Mi perfil público", detalle: "Foto, motivo y actividades que ven los donadores" },
  { href: "/grupo/especie", titulo: "Donaciones en especie", detalle: "Confirmar la recepción de lo que donan a tus campañas" },
];

export const ACCIONES_RS: Accion[] = [
  { href: "/rs/seguimiento", titulo: "Seguimiento", detalle: "Pendientes y donaciones recibidas, liberadas y por liberar" },
  { href: "/rs/cursos", titulo: "Cursos de fortalecimiento", detalle: "Marcar los cursos completados por cada grupo" },
  { href: "/rs/habilitacion", titulo: "Habilitación", detalle: "Aprobar grupos y emitir el Sello Renova" },
  { href: "/rs/evidencias", titulo: "Evidencias", detalle: "Revisar las evidencias de cada hito" },
  { href: "/rs/certificados", titulo: "Certificados de donación", detalle: "Emitir el certificado de cada aporte confirmado" },
  { href: "/rs/especie", titulo: "Donaciones en especie", detalle: "Validar o rechazar lo que registran los donadores" },
  { href: "/rs/donadores", titulo: "Donadores", detalle: "Verificar a los donadores externos" },
  { href: "/rs/campanas", titulo: "Campañas", detalle: "Revisar, aprobar o devolver campañas" },
  { href: "/rs/auditoria", titulo: "Historial de aprobaciones", detalle: "Quién aprobó qué y cuándo" },
];

export const ACCIONES_ADMIN_PROPIAS: Accion[] = [
  { href: "/admin/usuarios", titulo: "Usuarios y roles", detalle: "Activar, desactivar y cambiar roles" },
  { href: "/admin/cursos", titulo: "Catálogo de cursos", detalle: "Configurar los cursos de fortalecimiento" },
  { href: "/admin/auditoria", titulo: "Auditoría", detalle: "Últimos cambios registrados" },
  { href: "/admin/parametros", titulo: "Parámetros", detalle: "Presupuesto mínimo y tasa COP/USDC" },
];

export const ACCIONES_DONADOR: Accion[] = [
  { href: "/donador/estado", titulo: "Mi verificación", detalle: "Estado de la verificación de la fundación" },
  { href: "/donador/certificados", titulo: "Mis certificados", detalle: "Ver y descargar el certificado de cada aporte" },
  { href: "/donador/especie", titulo: "Mis donaciones en especie", detalle: "Ver el estado de lo que has registrado" },
  { href: "/campanas", titulo: "Campañas publicadas", detalle: "Ver las campañas que puedes apoyar" },
];
