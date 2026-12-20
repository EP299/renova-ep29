-- Umbrales de las alertas de donaciones en especie (issue #50, RF-57). Configurables por el admin (RNF-14).
INSERT INTO parametro (clave, valor) VALUES ('dias_alerta_transito', '15'), ('dias_alerta_validada', '15')
  ON CONFLICT (clave) DO NOTHING;
