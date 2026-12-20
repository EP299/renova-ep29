-- Endurecimiento de la autenticación (issue #33).

-- Nonces de login ya usados: un desafío firmado no se puede reutilizar (replay).
CREATE TABLE IF NOT EXISTS nonce_usado (
  nonce text PRIMARY KEY,
  usado_en timestamptz NOT NULL DEFAULT now()
);

-- Contadores del límite de peticiones por IP (ventana fija).
CREATE TABLE IF NOT EXISTS limite_peticion (
  clave text NOT NULL,
  ventana bigint NOT NULL,
  cuenta int NOT NULL DEFAULT 0,
  expira timestamptz NOT NULL,
  PRIMARY KEY (clave, ventana)
);

-- Versión de sesión: al cerrar sesión sube y los tokens anteriores dejan de valer.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS token_version int NOT NULL DEFAULT 0;
