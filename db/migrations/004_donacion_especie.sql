-- Donaciones en especie con custodia (issue #45; SRS v0.5 sección 3.10, propuesto).
-- El valor en especie es informativo: nunca se suma a los aportes en USDC.

ALTER TABLE donacion_especie DROP CONSTRAINT IF EXISTS donacion_especie_estado_check;
-- Antes 'pendiente' era "pendiente de validación"; ahora es 'registrada'.
UPDATE donacion_especie SET estado = 'registrada' WHERE estado = 'pendiente';
ALTER TABLE donacion_especie ALTER COLUMN estado SET DEFAULT 'registrada';
ALTER TABLE donacion_especie ADD CONSTRAINT donacion_especie_estado_check
  CHECK (estado IN ('registrada','rechazada','validada','en_transito','entregada','en_uso','cancelada'));

-- donador_id queda nullable solo por compatibilidad con filas anteriores a esta migración; el dominio siempre lo exige.
ALTER TABLE donacion_especie
  ADD COLUMN IF NOT EXISTS donador_id uuid REFERENCES donador(id),
  ADD COLUMN IF NOT EXISTS entregable_id uuid REFERENCES entregable(id),
  ADD COLUMN IF NOT EXISTS categoria text,
  ADD COLUMN IF NOT EXISTS cantidad numeric NOT NULL DEFAULT 1 CHECK (cantidad > 0),
  ADD COLUMN IF NOT EXISTS valor_validado numeric CHECK (valor_validado IS NULL OR valor_validado > 0),
  ADD COLUMN IF NOT EXISTS municipio text,
  ADD COLUMN IF NOT EXISTS municipio_codigo text CHECK (municipio_codigo IS NULL OR municipio_codigo ~ '^[0-9]{5}$'),
  ADD COLUMN IF NOT EXISTS fecha_prevista date,
  ADD COLUMN IF NOT EXISTS motivo text,
  ADD COLUMN IF NOT EXISTS recepcion_confirmada_por uuid REFERENCES usuario(id),
  ADD COLUMN IF NOT EXISTS recepcion_confirmada_en timestamptz,
  ADD COLUMN IF NOT EXISTS creada_en timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS idx_donacion_especie_donador_id ON donacion_especie(donador_id);
CREATE INDEX IF NOT EXISTS idx_donacion_especie_estado ON donacion_especie(estado);

-- Un movimiento por cambio de estado. 'detalle_privado' (sede, dirección) nunca se publica.
CREATE TABLE IF NOT EXISTS movimiento_custodia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donacion_id uuid NOT NULL REFERENCES donacion_especie(id),
  estado text NOT NULL
    CHECK (estado IN ('registrada','rechazada','validada','en_transito','entregada','en_uso','cancelada')),
  zona text,
  detalle_privado text,
  nota text,
  evidencia_sha256 text,
  evidencia_key text,
  usuario_id uuid REFERENCES usuario(id),
  fecha timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_movimiento_custodia_donacion_id ON movimiento_custodia(donacion_id);

-- Ancla on-chain (RF-55, depende de la pregunta 21 del SRS). Una por paso; tx_hash se llena al enviarla.
CREATE TABLE IF NOT EXISTS ancla_especie (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donacion_id uuid NOT NULL REFERENCES donacion_especie(id),
  paso text NOT NULL CHECK (paso IN ('validacion','entrega')),
  etiqueta text NOT NULL,
  hash_registro text NOT NULL,
  tx_hash text UNIQUE,
  creada_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (donacion_id, paso)
);
