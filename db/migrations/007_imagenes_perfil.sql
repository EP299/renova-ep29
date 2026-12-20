-- Imágenes de campañas y perfil público del grupo (issue #73).
-- Las imágenes se reducen en el navegador y se guardan aquí (máx. 1,5 MB, JPG/PNG/WebP).
CREATE TABLE IF NOT EXISTS imagen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  datos bytea NOT NULL,
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
  sha256 text NOT NULL,
  bytes int NOT NULL CHECK (bytes > 0 AND bytes <= 1572864),
  subida_por uuid NOT NULL REFERENCES usuario(id),
  -- Quien sube confirma que tiene autorización para publicarla (puede haber menores).
  consentimiento boolean NOT NULL CHECK (consentimiento),
  creada_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE grupo ADD COLUMN IF NOT EXISTS motivo text CHECK (motivo IS NULL OR char_length(motivo) <= 600);
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS actividades text CHECK (actividades IS NULL OR char_length(actividades) <= 800);
ALTER TABLE grupo ADD COLUMN IF NOT EXISTS foto_id uuid REFERENCES imagen(id) ON DELETE SET NULL;
ALTER TABLE campana ADD COLUMN IF NOT EXISTS portada_id uuid REFERENCES imagen(id) ON DELETE SET NULL;
