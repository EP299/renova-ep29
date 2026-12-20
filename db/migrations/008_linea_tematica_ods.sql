-- #77: las líneas temáticas y los ODS de las campañas se limitan a los de la fundación
-- (conservación, economía circular, turismo sostenible, desarrollo territorial; ODS 4, 11, 12, 13 y 17).
-- Alinea los datos de demo anteriores; los valores que ya coinciden no cambian.
UPDATE campana SET linea_tematica = CASE
  WHEN linea_tematica IN ('Conservación','Economía circular','Turismo sostenible','Desarrollo territorial') THEN linea_tematica
  WHEN linea_tematica = 'Medio ambiente' THEN 'Conservación'
  WHEN linea_tematica IN ('Educación','Deporte y cultura','Cultura') THEN 'Desarrollo territorial'
  ELSE NULL END
WHERE linea_tematica IS NOT NULL;

UPDATE campana SET ods = ARRAY(SELECT x FROM unnest(ods) AS x WHERE x IN ('4','11','12','13','17'))
WHERE ods IS NOT NULL;

ALTER TABLE campana
  ADD CONSTRAINT campana_linea_tematica_chk
    CHECK (linea_tematica IS NULL OR linea_tematica IN ('Conservación','Economía circular','Turismo sostenible','Desarrollo territorial')),
  ADD CONSTRAINT campana_ods_chk
    CHECK (ods IS NULL OR ods <@ ARRAY['4','11','12','13','17']::text[]);
