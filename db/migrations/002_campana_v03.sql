-- SRS v0.3: estado 'descartada', plazo de financiación y tasa COP/USDC congelada al publicar.

ALTER TABLE campana DROP CONSTRAINT IF EXISTS campana_estado_check;

-- Antes 'corregida' era la devolución de RS; ahora esa devolución es 'rechazada'. El historial no se toca.
UPDATE campana SET estado = 'rechazada' WHERE estado = 'corregida';

ALTER TABLE campana ADD CONSTRAINT campana_estado_check
  CHECK (estado IN ('borrador','subida','en_revision','corregida','aprobada','publicada','en_ejecucion','completada','rechazada','descartada','cancelada'));

ALTER TABLE campana ADD COLUMN IF NOT EXISTS plazo_financiacion timestamptz;
ALTER TABLE campana ADD COLUMN IF NOT EXISTS tasa_cop_usdc numeric;
