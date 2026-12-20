# Guion del video de demostración (#25)

**Duración objetivo:** 4:30 a 5:00 minutos. **Idioma:** español. **Formato:** grabación de pantalla con voz en off, un solo recorrido sin cortes largos.
**Mensaje central:** *cada peso donado se puede seguir hasta lo que financió, y nadie puede mover el dinero sin evidencia aprobada.*

> Estado: borrador. El flujo completo en testnet (aporte, evidencia, liberación) debe ensayarse de punta a punta antes de grabar; este guion asume que funciona. Si algún paso falla en el ensayo, se graba el resto y se explica la limitación en voz en off, sin ocultarla.

## Antes de grabar (checklist)

- [ ] Base con datos de demo cargados (`SEED_DEMO=true`, ver README "Datos de demo") y las tres wallets de demo con XLM de prueba y trustline USDC.
- [ ] La wallet del donador verificado tiene USDC de prueba (faucet de Circle, red Stellar) para aportar ≥ 25 USDC.
- [ ] Sesiones listas en pestañas separadas: RS, grupo (Ritmo y Reciclaje), donador, y la vista pública sin sesión.
- [ ] Un archivo de evidencia de ejemplo (foto sin rostros ni datos personales).
- [ ] Explorador de testnet abierto en otra pestaña.
- [ ] Ensayo completo con cronómetro; borrar datos de ensayo antes de la toma final.
- [ ] Sin claves, semillas ni `.env` visibles en pantalla.

## Guion por escenas

| Tiempo | Pantalla | Voz en off |
|---|---|---|
| **0:00–0:30** Problema | Portada de Renova | "Donar a organizaciones pequeñas exige confianza: no se sabe si el dinero llega ni en qué se usa. Según el Programa Mundial de Alimentos, su plataforma Building Blocks evitó gastos duplicados de ayuda con registros anónimos y verificables. Renova aplica esa idea a la donación con trazabilidad: cada aporte queda atado a hitos y a evidencia." |
| **0:30–1:00** Solución | Diagrama del README ("Flujo de la aplicación") | "Reciclando Sonrisas fortalece a grupos locales. Quien completa la formación recibe el Sello Renova en Stellar. Sus campañas se financian con USDC retenido en un escrow de Trustless Work, y solo se libera cuando RS aprueba la evidencia de cada hito." |
| **1:00–1:50** Habilitación y Sello | RS: `/rs/cursos` → marca el curso pendiente. Grupo: `/grupo/sello` → activa el sello (firma en wallet). RS: `/rs/habilitacion` → aprueba. Luego `/verificar` | "El Colectivo Demo completa su último curso. El grupo activa su sello firmando con su wallet: la plataforma nunca ve claves privadas. RS aprueba y el sello se emite en la red. Cualquiera puede verificarlo aquí, sin cuenta: vigente, con su hash en el explorador." |
| **1:50–2:30** Campaña y escrow | Grupo: campaña "Tambores y equipo de sonido" (1.000.000 COP, 3 hitos). RS: `/rs/campanas` → aprueba (firma) → publica | "Ritmo y Reciclaje propone comprar tambores y un equipo de sonido: un millón de pesos en tres hitos. RS la revisa, la aprueba y se crea el escrow en testnet, con un release por hito. Se publica con la tasa del día congelada." |
| **2:30–3:10** Donación | Donador: `/campanas` → Donar → firma → confirmación. Luego `/donador/certificados` | "Un donador verificado aporta USDC de prueba. Firma en su wallet y el dinero queda retenido en el escrow, no en la cuenta del grupo. RS le emite el certificado, que puede descargar en PDF, con el hash de su transacción." |
| **3:10–3:50** Evidencia y liberación | Grupo: sube evidencia del hito 1. RS: `/rs/evidencias` → aprueba → libera (firma) | "El grupo compró los tambores y sube la evidencia. RS la revisa buscando que no haya rostros de menores ni datos personales, la aprueba y libera ese hito. Solo ese monto sale del escrow." |
| **3:50–4:30** Transparencia | Vista pública sin sesión: `/campanas/[id]/transparencia` → recibido, liberado, pendiente, hash en el explorador. Panel `/rs/seguimiento` | "Cualquier persona puede auditar la campaña: lo recibido, lo liberado y lo que falta, con enlace a cada transacción. RS ve en un solo panel qué está pendiente y los totales por campaña y por donador." |
| **4:30–5:00** Privacidad y cierre | README "Revisión de privacidad on-chain" | "En la cadena solo hay wallets, montos, hashes y el sello. Ningún nombre, contacto ni dato de menores: eso vive en la base de datos y se revisa antes de publicarse. Renova: donaciones protegidas y verificables." |

## Lo que se dice con honestidad

- Todo corre en **Stellar testnet** con USDC de prueba; no hay dinero real.
- Las donaciones en especie están implementadas (registro, custodia, entrega y ancla on-chain) y probadas con pruebas automáticas; el ancla aún no se probó a mano con la wallet real de RS (#56). El CSV, el perfil de impacto y la revisión asistida por IA **no están en esta versión** (son opcionales).
- La cifra del PMA es la que publica el propio programa; no la verificamos.
- Si un paso se grabó con datos precargados (por ejemplo, el sello de Ritmo y Reciclaje es solo una precondición en la base de datos), se dice.

## Tomas de respaldo

Si la red de testnet falla el día de la grabación: grabar las escenas de interfaz y mostrar, para lo on-chain, transacciones ya hechas en el explorador.

## Entrega

- [ ] Subir el video y enlazarlo en el README, junto con el repositorio y la demo desplegada.
- [ ] Fecha límite: domingo 20 de diciembre, 11:59 p. m.
