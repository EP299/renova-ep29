# Integración Trustless Work (testnet)

Fuentes oficiales: [REST intro](https://docs.trustlesswork.com/trustless-work/api-rest/introduction.md), [Multi Release](https://docs.trustlesswork.com/trustless-work/api-rest/deploy-1.md), [Send Transaction](https://docs.trustlesswork.com/trustless-work/api-rest/helpers/send-transaction.md), [Testnet Tokens](https://docs.trustlesswork.com/trustless-work/introduction/stellar-and-soroban-the-backbone-of-trustless-work/testnet-tokens.md), [Request API Key](https://docs.trustlesswork.com/trustless-work/introduction/developer-resources/request-api-key.md) y el OpenAPI público `https://dev.api.trustlesswork.com/docs-json` (Swagger en `/docs`), que prevalece sobre las páginas cuando difieren.

## Base y autenticación
- Testnet: `https://dev.api.trustlesswork.com` (mainnet: `https://api.trustlesswork.com`).
- Header `x-api-key: <clave>` en todas las llamadas (OpenAPI `securitySchemes`). Límite: 50 peticiones / 60 s por cliente.
- Las operaciones de escritura devuelven `{ status: "SUCCESS", unsignedTransaction }` (HTTP 201). La wallet del rol firma; luego se envía el XDR firmado.

## Endpoints (multi-release)
| Acción | Método y ruta | Cuerpo |
|---|---|---|
| Desplegar | `POST /deployer/multi-release` | `signer, engagementId, title, description, roles{approver, serviceProvider, platformAddress, releaseSigner, disputeResolver}, platformFee, milestones[{description, amount, receiver}], trustline{address, symbol}` |
| Fondear | `POST /escrow/multi-release/fund-escrow` | `contractId, signer, amount` (number) |
| Estado de hito (evidencia) | `POST /escrow/multi-release/change-milestone-status` | `contractId, milestoneIndex (string), newEvidence, newStatus, serviceProvider` |
| Aprobar hito | `POST /escrow/multi-release/approve-milestone` | `contractId, milestoneIndex, approver` |
| Liberar hito | `POST /escrow/multi-release/release-milestone-funds` | `contractId, milestoneIndex, releaseSigner` |
| Enviar firmada | `POST /helper/send-transaction` | `{ signedXdr }` |
| Consultar | `GET /helper/get-escrow-by-contract-ids?contractIds=...&validateOnChain=true` | devuelve lista con `milestones[].flags{approved,released,disputed,resolved}`, `balance` |

Respuesta de `send-transaction` (200): `{ status, message, contractId?, escrow? }`. Tras el despliegue, el `contractId` (C...) sale de aquí (solo el ejemplo del OpenAPI lo muestra; ver NO VERIFICADO).

## Roles en nuestro diseño
| Campo | Wallet |
|---|---|
| `signer` (deploy) | RS |
| `roles.approver`, `releaseSigner`, `disputeResolver`, `platformAddress` | RS |
| `roles.serviceProvider` y `milestones[].receiver` | wallet del grupo |
| `signer` de `fund-escrow` | cada donante (RS o externo) |
| `serviceProvider` de `change-milestone-status` | wallet del grupo (la API rechaza a otro) |

Un hito = un elemento de `milestones` con su `amount`; `milestoneIndex` es la posición (base 0 NO VERIFICADO; el ejemplo usa "1").

## Varios donantes
La página de tipos dice que multi-release se fondea "upfront or in parts", y el estado "Partially Funded" existe ([Funding Phase](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle/funding-phase.md)): cualquier wallet con trustline puede depositar. No hay fondeo por hito: el saldo (`balance`) es un único fondo del contrato.

## USDC testnet
- Código `USDC`, emisor `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`. En el deploy se usa `trustline: { address: <emisor>, symbol: "USDC" }` (como el ejemplo del OpenAPI).
- Cada wallet (RS, grupo, donantes) necesita trustline USDC (sube la reserva mínima 0,5 XLM). XLM de prueba: Stellar Lab (friendbot). USDC de prueba: añadir trustline y pedir en `faucet.circle.com` (red Stellar).

## Cuidados
- Tasa fija: monto USDC = COP / 4000 (`copToUsdc`, 7 decimales).
- Montos de hito en USDC suman el objetivo; sobrefondeo permitido por el modelo de estados.
- Mainnet cobra 0,3 % de protocolo (no aplica en testnet).
- Máximo 50 hitos. Errores 500 devuelven texto de causa (rol equivocado, hito ya liberado, etc.).
- Las páginas docs y el OpenAPI difieren (roles/trustline como arreglo vs objeto, `plataformAddress`); usamos objeto y `platformAddress`, como el ejemplo del OpenAPI.

## NO VERIFICADO
1. Unidad de `amount` en fund/milestones (se asume USDC enteros/decimales, no stroops).
2. Unidad de `platformFee` (docs: 0.5; OpenAPI ejemplo: 5 y 50; "no puede exceder 99 %"). Si 0 es válido.
3. Que `milestoneIndex` empiece en 0.
4. Forma exacta de `send-transaction` tras deploy en producción (campo `contractId`).
5. **Liberación con fondeo parcial**: el error de release menciona "escrow balance does not match the defined earnings"; podría exigir saldo = suma de hitos (ver riesgo).
6. Valor de `newStatus` esperado para "completado" (ejemplo: `Completed`) y si la aprobación exige ese estado.
7. TTL de contratos (`extend-ttl` existe).
8. Si `fund-escrow` admite varios fondeos de distintos signers (probable, sin confirmación explícita).

## Qué debe hacer el usuario
1. Conectar la wallet RS (`GAG76Z...I5IO`) en `dapp.trustlesswork.com`, completar perfil (nombre, correo, caso de uso) y en Settings > API Keys > Testnet pulsar "Request API Key". Se muestra una sola vez: copiarla.
2. Poner en Railway/`.env`: `TRUSTLESS_API_URL=https://dev.api.trustlesswork.com` y `TRUSTLESS_API_KEY=<clave>`.
3. Fondear con XLM de prueba y añadir trustline USDC (emisor arriba) en las wallets de RS, del grupo y de donantes; pedir USDC en `faucet.circle.com`.
