# Modelo de datos (PostgreSQL)

Deriva de la sección 5 del [SRS](SRS.md). Los campos marcados "on-chain" guardan solo referencias públicas (hashes, wallets, montos). Los datos personales viven solo en `USUARIO` y `DONADOR`.

```mermaid
erDiagram
    USUARIO {
        uuid id PK
        text rol "admin | rs | grupo | donador"
        text wallet UK "direccion Stellar, unica"
        text nombre
        text contacto "PII, solo off-chain"
        bool activo
        timestamptz creado_en
    }
    GRUPO {
        uuid id PK
        uuid usuario_id FK "responsable"
        text nombre_organizacion
        text estado_habilitacion "en_formacion | listo | habilitado | revocado"
        timestamptz aprobado_en
        uuid aprobado_por FK
    }
    CURSO {
        uuid id PK
        text nombre
        int orden
        bool activo
    }
    PROGRESO_CURSO {
        uuid grupo_id FK
        uuid curso_id FK
        bool completado
        timestamptz fecha
        uuid marcado_por FK "RS"
    }
    SELLO {
        uuid id PK
        uuid grupo_id FK
        text asset_code "RENOVA"
        text emisor "cuenta RS"
        text tx_hash "on-chain"
        text estado "vigente | revocado"
        timestamptz emitido_en
        text revocacion_tx_hash "on-chain"
    }
    CAMPANA {
        uuid id PK
        uuid grupo_id FK
        text titulo
        text descripcion
        numeric meta
        numeric presupuesto
        text estado "borrador | subida | en_revision | corregida | aprobada | publicada | en_ejecucion | completada | rechazada | cancelada"
        text linea_tematica "opcional"
        text[] ods "opcional"
        text escrow_id "on-chain, Trustless Work"
        text escrow_tx_hash "on-chain"
        timestamptz publicada_en
    }
    HISTORIAL_ESTADO {
        uuid id PK
        uuid campana_id FK
        text estado_anterior
        text estado_nuevo
        text comentario
        uuid usuario_id FK
        timestamptz fecha
    }
    ENTREGABLE {
        uuid id PK
        uuid campana_id FK
        text descripcion
    }
    HITO {
        uuid id PK
        uuid campana_id FK
        int orden
        text descripcion
        numeric monto
        text estado "pendiente | evidencia_enviada | aprobado | liberado"
        text release_tx_hash "on-chain"
        timestamptz liberado_en
        uuid aprobado_por FK
    }
    EVIDENCIA {
        uuid id PK
        uuid hito_id FK
        text archivo_key "Railway Bucket"
        text sha256 "hash on-chain de referencia"
        text descripcion
        bool cumple_privacidad
        text estado "enviada | aprobada | rechazada"
        text motivo_rechazo
        uuid revisor_id FK
        timestamptz fecha
    }
    DONADOR {
        uuid id PK
        uuid usuario_id FK
        text nombre_o_razon_social "PII"
        bool es_fundacion
        text estado_verificacion "pendiente | verificado | rechazado"
        uuid verificado_por FK
    }
    APORTE {
        uuid id PK
        uuid campana_id FK
        uuid donador_id FK
        numeric monto_usdc
        text tx_hash UK "on-chain"
        bool anonimo
        text estado "pendiente | confirmado | fallido"
        timestamptz fecha
    }
    ATRIBUCION {
        uuid aporte_id FK
        uuid hito_id FK
        numeric monto_atribuido "reparto proporcional"
    }
    CERTIFICADO_DONACION {
        uuid id PK
        uuid aporte_id FK
        text tx_hash
        text archivo_key "PDF en Bucket"
        uuid emitido_por FK "RS"
        timestamptz fecha
    }
    AUDITORIA {
        uuid id PK
        uuid usuario_id FK
        text accion
        text entidad
        uuid entidad_id
        timestamptz fecha
    }
    PARAMETRO {
        text clave PK
        text valor "presupuesto_minimo, moneda_referencia"
    }
    PORTAFOLIO {
        uuid id PK
        uuid grupo_id FK
        text descripcion
        text linea_tematica
        text logo_key
        text historia_impacto
    }
    DIAGNOSTICO {
        uuid id PK
        uuid grupo_id FK
        text capacidades
        text brechas
        uuid cargado_por FK "RS"
        timestamptz fecha
    }
    DONACION_ESPECIE {
        uuid id PK
        uuid campana_id FK
        text descripcion
        numeric valor_estimado
        text estado "pendiente | validada | rechazada"
    }

    USUARIO ||--o| GRUPO : "es responsable de"
    USUARIO ||--o| DONADOR : "tiene perfil"
    USUARIO ||--o{ AUDITORIA : "genera"
    GRUPO ||--o{ PROGRESO_CURSO : "avanza"
    CURSO ||--o{ PROGRESO_CURSO : "se registra en"
    GRUPO ||--o| SELLO : "recibe"
    GRUPO ||--o{ CAMPANA : "crea"
    GRUPO ||--o| PORTAFOLIO : "mantiene"
    GRUPO ||--o{ DIAGNOSTICO : "tiene"
    CAMPANA ||--o{ ENTREGABLE : "incluye"
    CAMPANA ||--o{ HITO : "se divide en"
    CAMPANA ||--o{ HISTORIAL_ESTADO : "registra"
    CAMPANA ||--o{ APORTE : "recibe"
    CAMPANA ||--o{ DONACION_ESPECIE : "recibe"
    HITO ||--o{ EVIDENCIA : "se prueba con"
    DONADOR ||--o{ APORTE : "realiza"
    APORTE ||--o| CERTIFICADO_DONACION : "genera"
    APORTE ||--o{ ATRIBUCION : "se reparte en"
    HITO ||--o{ ATRIBUCION : "se financia con"
```

## Decisiones

- Escrow y liberación viven dentro de `CAMPANA` e `HITO` (uno por campaña, uno por hito).
- `HITO.monto` va en la moneda de referencia (COP); `APORTE.monto_usdc` en USDC. La conversión (tasa fija configurable en `PARAMETRO`) está pendiente en el SRS (pregunta abierta).
- `PORTAFOLIO`, `DIAGNOSTICO` y `DONACION_ESPECIE` son opcionales (propuestos).
