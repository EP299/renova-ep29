-- La tasa COP/USDC queda congelada cuando la campaña ya tiene escrow: cambiarla desalinearía la meta del escrow.
-- Idempotente: CREATE OR REPLACE + DROP TRIGGER IF EXISTS.

CREATE OR REPLACE FUNCTION campana_tasa_bloqueada() RETURNS trigger AS $$
BEGIN
  IF OLD.escrow_id IS NOT NULL AND NEW.tasa_cop_usdc IS DISTINCT FROM OLD.tasa_cop_usdc THEN
    RAISE EXCEPTION 'La tasa COP/USDC no puede cambiar una vez creado el escrow (campana %)', OLD.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_campana_tasa_bloqueada ON campana;
CREATE TRIGGER trg_campana_tasa_bloqueada
  BEFORE UPDATE OF tasa_cop_usdc ON campana
  FOR EACH ROW EXECUTE FUNCTION campana_tasa_bloqueada();
