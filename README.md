# Renova

Plataforma para llevar a una organización comunitaria del Atlántico **de la capacitación al financiamiento**, con cada donación protegida en un escrow y verificable en la blockchain. Proyecto del reto *Renova · Bloque Solidario* (QuillaBlocks × Reciclando Sonrisas).

## Cómo funciona

1. **Fortalecimiento:** Reciclando Sonrisas marca los cursos completados por cada grupo beneficiario.
2. **Habilitación:** al completar todos los cursos, el grupo recibe el **Sello Renova**, un activo en Stellar que cualquiera puede verificar.
3. **Campaña:** el grupo propone su proyecto (meta, presupuesto, entregables e hitos de pago) y la fundación lo aprueba.
4. **Donación protegida:** los aportes quedan en un escrow y se liberan por hito cuando el grupo sube evidencia y la fundación la aprueba.
5. **Transparencia:** donantes y fundación ven cuánto entró, cuánto se liberó y con qué evidencia.
6. **Perfil público:** cada grupo tiene una página con su foto, por qué lo hace, qué hace y sus campañas (portada, estado, hitos liberados y evidencias aprobadas).
7. **Donaciones en especie:** además de USDC, un donador verificado puede registrar bienes; RS los valida, el grupo confirma la recepción con evidencia y RS puede anclar en la cadena solo una etiqueta y un hash.

Ningún dato personal va a la blockchain: solo direcciones de wallet, montos, hashes de evidencia y el sello.

## Flujo de la aplicación

```mermaid
flowchart TD
  subgraph A["1. Acceso"]
    A1["Conecta wallet<br/>Freighter, xBull, etc."] --> A2["Firma desafío<br/>sin entregar claves"] --> A3["Sesión y rol<br/>Admin, RS, grupo, donador"]
  end
  subgraph B["2. Habilitación del grupo"]
    B1["RS marca cursos<br/>checklist del grupo"] --> B2["Grupo activa sello<br/>crea la trustline"] --> B3["RS aprueba y emite<br/>1 RENOVA al grupo"]
  end
  subgraph C["3. Campaña"]
    C1["Grupo crea y envía<br/>meta, hitos, entregables"] --> C2["RS revisa<br/>aprueba, devuelve, rechaza"] --> C3["Escrow y publicación<br/>Trustless Work"]
    C2 -. devuelve con observaciones .-> C1
  end
  subgraph D["4. Donación por hitos"]
    D1["Donador aporta<br/>USDC testnet al escrow"] --> D2["Grupo sube evidencia<br/>hash SHA-256"] --> D3["RS aprueba y libera<br/>un release por hito"]
  end
  subgraph E["5. Transparencia"]
    E1["Verificar sello<br/>pública, sin cuenta"]
    E2["Campaña pública<br/>recibido y liberado"]
    E3["Certificado de donación<br/>emitido por RS"]
  end
  A --> B --> C --> D --> E
  classDef hecho fill:#E1F5EE,stroke:#0F6E56,color:#085041
  classDef pendiente fill:#EFEFEF,stroke:#5E5E5E,color:#2C2C2C,stroke-dasharray:4 3
  class A1,A2,A3,B1,B2,B3,C1,C2,C3,D1,D2,D3,E1,E2,E3 hecho
```

Leyenda: verde = implementado en main (estado al 2026-12-20). El flujo completo se probó en testnet: aprobar la campaña crea el escrow, que solo se puede crear si la wallet del grupo tiene la trustline de USDC.

El Sello Renova es el activo RENOVA en Stellar testnet. La verificación pública en `/verificar` consulta la red Stellar, no la base de datos.

## Stack (propuesto)

- Next.js + TypeScript + Tailwind CSS
- PostgreSQL y Railway Bucket, desplegado en Railway
- Stellar testnet con [Trustless Work](https://docs.trustlesswork.com) (escrow multi-release)
- Stellar Wallets Kit (Freighter, xBull, Albedo, LOBSTR y otras billeteras compatibles)

## Documentación

- [Especificación de requisitos (SRS)](docs/SRS.md)

## Estado

Hackathon del 19-20 de diciembre de 2026. Todo corre en testnet. Implementado: fortalecimiento y Sello Renova, campañas con escrow por hitos, donaciones en USDC, evidencias y liberación, transparencia pública, certificados, perfiles públicos con imágenes y donaciones en especie con ancla opcional.

Pendiente: probar a mano el ancla on-chain con la wallet real de RS (#56), la firma de la revisión de privacidad (#24) y la grabación del video (#25). Opcional: revisión de evidencia con IA (#30).

## Despliegue

Railway (proyecto `renova`): servicio web desde `main`, PostgreSQL y Railway Bucket. Demo en https://web-production-cd55dd7d.up.railway.app (salud: `/api/health`). Variables de entorno en `.env.example`.

### Wallets y roles

- `SEED_ADMIN_WALLET`: wallet del administrador (también actúa como RS si coincide con `SEED_RS_WALLET`). Al cambiarla, el seed crea el nuevo admin; el anterior sigue existiendo en la base.
- `SEED_RS_WALLET` (o `RENOVA_ISSUER`): wallet de Reciclando Sonrisas y emisora del Sello Renova. Debe tener la clave disponible para firmar.
- **Trustline de USDC:** la wallet del grupo (receptor del escrow) y las de los donadores necesitan XLM de prueba y la trustline de USDC (emisor `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`). Sin ella, aprobar una campaña falla con "No se pudo completar la operación con Trustless Work" (el detalle, "receiver sin el activo USDC", solo queda en el log del servidor).
- Un donador debe estar verificado por RS o el admin para aportar.
- Guarda la frase de recuperación de cada wallet: sin ella no se recupera la cuenta.

## Desarrollo local

```bash
npm install
cp .env.example .env   # completar valores
npm run dev
```

Pruebas: `npm run test:<área>` (por ejemplo `test:campanas`, `test:imagenes`, `test:privacidad`). Usan una base en memoria y no tocan testnet, salvo `test:ancla:testnet`.

## Datos de demo

Datos de prueba opcionales para recorrer el flujo completo en testnet. Son idempotentes: volver a cargarlos no duplica filas ni reinicia estados avanzados.

**Cómo cargarlos.** Define `SEED_DEMO=true` en `.env` y elige una opción:

```bash
npm run db:seed   # solo carga la seed
npm start         # ejecuta la seed antes de arrancar; si falla, el servidor arranca igual
```

**Wallets.** Usa wallets públicas de testnet (nunca claves secretas): `SEED_GRUPO_WALLET`, `SEED_GRUPO2_WALLET`, `SEED_DONADOR_WALLET` y `SEED_DONADOR2_WALLET`. Requiere `SEED_RS_WALLET`; sin ella no se carga nada de la demo. Cada wallet que firme transacciones necesita XLM de prueba y trustline de USDC.

**Qué se siembra.**

| Registro | Estado inicial |
|---|---|
| Colectivo demo Atlántico (`SEED_GRUPO_WALLET`) | En formación, 2 de 3 cursos completados |
| Ritmo y Reciclaje (`SEED_GRUPO2_WALLET`) | Habilitado, con la campaña siguiente |
| "Tambores y equipo de sonido para Ritmo y Reciclaje" | En revisión, meta y presupuesto 1.000.000 COP, hitos de 500.000 / 250.000 / 250.000 |
| Donante Externo Verificado (`SEED_DONADOR_WALLET`) | Verificado |
| Donante Pendiente de Verificación (`SEED_DONADOR2_WALLET`) | Pendiente |

**Qué no se siembra.** Aportes, escrows, hashes de transacción, evidencias y certificados. Salen del flujo real en testnet.

**Orden sugerido de demo.**

1. RS verifica al donador pendiente.
2. RS aprueba la campaña de Ritmo y Reciclaje; se crea el escrow en Trustless Work.
3. RS publica la campaña.
4. El donador aporta USDC de prueba al escrow.
5. El grupo sube evidencia de un hito.
6. RS aprueba la evidencia y libera el hito.
7. Transparencia pública: campaña con lo recibido y lo liberado.
8. Habilitación en vivo del primer grupo (Colectivo demo Atlántico): RS marca cursos, el grupo activa el sello y RS lo aprueba. Luego verifica en `/verificar`.

> **Nota:** el sello de Ritmo y Reciclaje es solo una precondición en la base de datos, sin hash de transacción. `/verificar` consulta la cadena real, así que el sello on-chain se demuestra con la habilitación en vivo del primer grupo.

### Datos simulados (campañas ya avanzadas)

Para ver la plataforma "andando" sin esperar el flujo en testnet (pruebas internas y demo), define además `SEED_DEMO_SIMULADO=true` (junto con `SEED_DEMO=true`). Es idempotente y no toca la campaña de la demo en vivo.

| Qué se crea | Detalle |
|---|---|
| Grupo "Semillas del Caribe (simulado)" | Habilitado, 3/3 cursos, sello vigente sin hash, portafolio |
| 3 donadores simulados | Verificados; fundación, empresa y persona (uno aporta como anónimo) |
| Huerta comunitaria y compostaje en Soledad | En ejecución: 1 hito liberado, 1 con evidencia por revisar, 1 pendiente; 3 donaciones en especie (registrada, en tránsito, entregada) |
| Biblioteca móvil de reciclaje | Completada: todos los hitos liberados, atribuciones y certificados |
| Uniformes y balones para la escuela de fútbol | Publicada, financiada parcialmente (incluye un aporte del `SEED_DONADOR_WALLET` si existe) |
| Taller de lutería con residuos | Enviada, lista para que RS la revise |
| Reciclaje textil para mujeres cabeza de hogar | Rechazada, con comentario de RS |

**Qué es falso.** Nada de esto existe en la cadena: todo hash o id on-chain empieza por `SIMULADO-` y las wallets son marcadores sin clave (nadie inicia sesión con ellas). Los enlaces a Stellar Expert y las descargas de evidencia de estos registros no abren nada, y no se puede donar ni liberar contra sus escrows. Para mostrar la cadena real usa la campaña en vivo (Ritmo y Reciclaje).

Prueba: `npm run test:demo-simulado`.

## Revisión de privacidad on-chain (RNF-01, RNF-02, RNF-04)

Revisión del 19-dic-2026 sobre todo lo que la plataforma escribe en Stellar testnet y en Trustless Work. Se repite con `npm run test:privacidad` (11 comprobaciones automáticas). Actualizada el 19-dic-2026 para incluir el ancla on-chain de las donaciones en especie (fila 10).

| # | Verificación | Resultado |
|---|---|---|
| 1 | Qué se escribe on-chain: wallets, montos en USDC, hashes SHA-256, el Sello Renova (activo `RENOVA`) e identificadores de campaña, escrow y transacción | Cumple |
| 2 | Creación del escrow: título y descripción son etiquetas neutras (`Renova · campaña <id>`) y los hitos se llaman `Hito N`. El texto libre del grupo (título, descripción, hitos) **no** se envía a la cadena | Cumple (corregido en esta revisión: antes se enviaban esos textos) |
| 3 | Evidencia del hito: a la cadena solo va `sha256:<hash>`; la descripción escrita por el grupo y el archivo se quedan en la base de datos y el bucket | Cumple (corregido: antes se enviaba también la descripción) |
| 4 | Memos: ninguna transacción Stellar escribe memos | Cumple |
| 5 | Operaciones Stellar usadas: `setOptions`, `changeTrust`, `setTrustLineFlags`, `payment`, `clawback` (sello) y `manageData` (desafío de login, que se firma pero nunca se envía a la red, y ancla de donaciones en especie, fila 10) | Cumple |
| 6 | Nombre del activo del sello: `RENOVA` (sin datos de beneficiarios ni de menores) | Cumple |
| 7 | Datos de donadores y beneficiarios: nombres, contactos y perfiles viven solo en PostgreSQL; las páginas públicas no los muestran | Cumple |
| 8 | Evidencias con menores: se publican solo evidencias aprobadas por RS y con la confirmación de privacidad; `archivo_key` nunca se expone | Cumple (el control de rostros lo hace la revisión de RS) |
| 9 | Secretos: sin `.env` versionados, `.env.example` sin valores, sin semillas secretas Stellar ni llaves de API en los archivos versionados; la plataforma nunca guarda claves privadas (firma en la wallet del usuario) | Cumple |
| 10 | Ancla de donaciones en especie (RF-55): una operación `manageData` firmada por RS con nombre `renova:esp:<id corto>:<val\|ent>:<AAAAMMDDThhmmZ>:<código DANE>` y como valor un hash SHA-256 de 32 bytes. El servidor rechaza cualquier otro nombre, valor, memo u operación. El hash resume solo datos públicos de la donación (sin donador, detalle del lugar, notas ni archivos). No mueve dinero | Cumple (cubierto por `test:ancla`, `test:especie` y `test:privacidad`; falta la prueba real con `test:ancla:testnet`) |

**Imágenes (#73).** Las fotos de perfil y portadas de campaña las sube el grupo, se reducen en el navegador (máx. 1,5 MB, JPG/PNG/WebP) y se guardan en PostgreSQL, nunca en la cadena. Quien sube confirma que tiene autorización para publicarlas (puede haber menores). Se publican sin revisión previa de RS por decisión del equipo; solo se sirven si son la foto de un grupo activo o la portada de una campaña visible.

**Limitaciones conocidas.** (a) El título, la descripción y los hitos de la campaña ya no se ven en el panel de Trustless Work; se ven en la página pública de transparencia de Renova. (b) La revisión de secretos cubre los archivos versionados actuales, no es una auditoría de todo el historial de git. (c) Las direcciones de wallet son públicas por diseño; quien conozca una wallet puede ver sus movimientos en el explorador. (d) Donaciones en especie: la tabla `ancla_especie` (migración 004) solo guarda `etiqueta` y `hash_registro`, y solo se escribe cuando RS firma el ancla desde su wallet (rutas `ancla/preparar` y `ancla/confirmar`); esa firma aún no se probó a mano en testnet con la wallet real de RS (#56). Al hacerlo hay que repetir esta revisión y confirmar que solo viaja el hash, sin descripción del bien, zona ni nombres.

**Revisión firmada por:** ______________________  **Fecha:** ____________
