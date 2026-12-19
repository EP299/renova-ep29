-- Esquema inicial Renova (docs/modelo-datos.md)

CREATE TABLE usuario (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rol text NOT NULL CHECK (rol IN ('admin','rs','grupo','donador')),
  wallet text NOT NULL UNIQUE,
  nombre text NOT NULL,
  contacto text,
  activo boolean NOT NULL DEFAULT true,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE grupo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL UNIQUE REFERENCES usuario(id),
  nombre_organizacion text NOT NULL,
  estado_habilitacion text NOT NULL DEFAULT 'en_formacion'
    CHECK (estado_habilitacion IN ('en_formacion','listo','habilitado','revocado')),
  aprobado_en timestamptz,
  aprobado_por uuid REFERENCES usuario(id)
);

CREATE TABLE curso (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL UNIQUE,
  orden int NOT NULL,
  activo boolean NOT NULL DEFAULT true
);

CREATE TABLE progreso_curso (
  grupo_id uuid NOT NULL REFERENCES grupo(id),
  curso_id uuid NOT NULL REFERENCES curso(id),
  completado boolean NOT NULL DEFAULT false,
  fecha timestamptz,
  marcado_por uuid REFERENCES usuario(id),
  PRIMARY KEY (grupo_id, curso_id)
);

CREATE TABLE sello (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL UNIQUE REFERENCES grupo(id),
  asset_code text NOT NULL DEFAULT 'RENOVA',
  emisor text NOT NULL,
  tx_hash text,
  estado text NOT NULL DEFAULT 'vigente' CHECK (estado IN ('vigente','revocado')),
  emitido_en timestamptz NOT NULL DEFAULT now(),
  revocacion_tx_hash text
);

CREATE TABLE campana (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL REFERENCES grupo(id),
  titulo text NOT NULL,
  descripcion text,
  meta numeric NOT NULL CHECK (meta > 0),
  presupuesto numeric NOT NULL CHECK (presupuesto > 0),
  estado text NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador','subida','en_revision','corregida','aprobada','publicada','en_ejecucion','completada','rechazada','cancelada')),
  linea_tematica text,
  ods text[],
  escrow_id text,
  escrow_tx_hash text,
  publicada_en timestamptz
);
CREATE INDEX idx_campana_grupo_id ON campana(grupo_id);
CREATE INDEX idx_campana_estado ON campana(estado);

CREATE TABLE historial_estado (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana_id uuid NOT NULL REFERENCES campana(id),
  estado_anterior text,
  estado_nuevo text NOT NULL,
  comentario text,
  usuario_id uuid REFERENCES usuario(id),
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_historial_estado_campana_id ON historial_estado(campana_id);

CREATE TABLE entregable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana_id uuid NOT NULL REFERENCES campana(id),
  descripcion text NOT NULL
);
CREATE INDEX idx_entregable_campana_id ON entregable(campana_id);

CREATE TABLE hito (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana_id uuid NOT NULL REFERENCES campana(id),
  orden int NOT NULL,
  descripcion text NOT NULL,
  monto numeric NOT NULL CHECK (monto > 0),
  estado text NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','evidencia_enviada','aprobado','liberado')),
  release_tx_hash text,
  liberado_en timestamptz,
  aprobado_por uuid REFERENCES usuario(id),
  UNIQUE (campana_id, orden)
);
CREATE INDEX idx_hito_campana_id ON hito(campana_id);

CREATE TABLE evidencia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hito_id uuid NOT NULL REFERENCES hito(id),
  archivo_key text NOT NULL,
  sha256 text,
  descripcion text,
  cumple_privacidad boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'enviada' CHECK (estado IN ('enviada','aprobada','rechazada')),
  motivo_rechazo text,
  revisor_id uuid REFERENCES usuario(id),
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_evidencia_hito_id ON evidencia(hito_id);

CREATE TABLE donador (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid NOT NULL UNIQUE REFERENCES usuario(id),
  nombre_o_razon_social text NOT NULL,
  es_fundacion boolean NOT NULL DEFAULT false,
  estado_verificacion text NOT NULL DEFAULT 'pendiente'
    CHECK (estado_verificacion IN ('pendiente','verificado','rechazado')),
  verificado_por uuid REFERENCES usuario(id)
);

CREATE TABLE aporte (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana_id uuid NOT NULL REFERENCES campana(id),
  donador_id uuid NOT NULL REFERENCES donador(id),
  monto_usdc numeric NOT NULL CHECK (monto_usdc > 0),
  tx_hash text NOT NULL UNIQUE,
  anonimo boolean NOT NULL DEFAULT false,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','confirmado','fallido')),
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_aporte_campana_id ON aporte(campana_id);
CREATE INDEX idx_aporte_donador_id ON aporte(donador_id);

CREATE TABLE atribucion (
  aporte_id uuid NOT NULL REFERENCES aporte(id),
  hito_id uuid NOT NULL REFERENCES hito(id),
  monto_atribuido numeric NOT NULL CHECK (monto_atribuido > 0),
  PRIMARY KEY (aporte_id, hito_id)
);

CREATE TABLE certificado_donacion (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aporte_id uuid NOT NULL UNIQUE REFERENCES aporte(id),
  tx_hash text,
  archivo_key text,
  emitido_por uuid REFERENCES usuario(id),
  fecha timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id uuid REFERENCES usuario(id),
  accion text NOT NULL,
  entidad text NOT NULL,
  entidad_id uuid,
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auditoria_entidad ON auditoria(entidad, entidad_id);

CREATE TABLE parametro (
  clave text PRIMARY KEY,
  valor text NOT NULL
);

CREATE TABLE portafolio (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL UNIQUE REFERENCES grupo(id),
  descripcion text,
  linea_tematica text,
  logo_key text,
  historia_impacto text
);

CREATE TABLE diagnostico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo_id uuid NOT NULL REFERENCES grupo(id),
  capacidades text,
  brechas text,
  cargado_por uuid REFERENCES usuario(id),
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_diagnostico_grupo_id ON diagnostico(grupo_id);

CREATE TABLE donacion_especie (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campana_id uuid NOT NULL REFERENCES campana(id),
  descripcion text NOT NULL,
  valor_estimado numeric CHECK (valor_estimado IS NULL OR valor_estimado > 0),
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','validada','rechazada'))
);
CREATE INDEX idx_donacion_especie_campana_id ON donacion_especie(campana_id);

CREATE INDEX idx_progreso_curso_curso_id ON progreso_curso(curso_id);
CREATE INDEX idx_atribucion_hito_id ON atribucion(hito_id);
CREATE INDEX idx_grupo_aprobado_por ON grupo(aprobado_por);
