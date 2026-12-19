# Renova

Plataforma para llevar a una organización comunitaria del Atlántico **de la capacitación al financiamiento**, con cada donación protegida en un escrow y verificable en la blockchain. Proyecto del reto *Renova · Bloque Solidario* (QuillaBlocks × Reciclando Sonrisas).

## Cómo funciona

1. **Fortalecimiento:** Reciclando Sonrisas marca los cursos completados por cada grupo beneficiario.
2. **Habilitación:** al completar todos los cursos, el grupo recibe el **Sello Renova**, un activo en Stellar que cualquiera puede verificar.
3. **Campaña:** el grupo propone su proyecto (meta, presupuesto, entregables e hitos de pago) y la fundación lo aprueba.
4. **Donación protegida:** los aportes quedan en un escrow y se liberan por hito cuando el grupo sube evidencia y la fundación la aprueba.
5. **Transparencia:** donantes y fundación ven cuánto entró, cuánto se liberó y con qué evidencia.

Ningún dato personal va a la blockchain: solo direcciones de wallet, montos, hashes de evidencia y el sello.

## Flujo de la aplicación

```mermaid
flowchart TD
  subgraph A["1. Acceso"]
    A1["Conecta wallet<br/>Freighter o Varial"] --> A2["Firma desafío<br/>sin entregar claves"] --> A3["Sesión y rol<br/>Admin, RS, grupo, donador"]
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
  class A1,A2,A3,B1,B2,B3,C1,C2,E1 hecho
  class C3,D1,D2,D3,E2,E3 pendiente
```

Leyenda: verde = implementado en main; gris punteado = pendiente o en desarrollo (estado al 2026-12-19).

El Sello Renova es el activo RENOVA en Stellar testnet. La verificación pública en `/verificar` consulta la red Stellar, no la base de datos.

## Stack (propuesto)

- Next.js + TypeScript + Tailwind CSS
- PostgreSQL y Railway Bucket, desplegado en Railway
- Stellar testnet con [Trustless Work](https://docs.trustlesswork.com) (escrow multi-release)
- Stellar Wallets Kit (Freighter / Varial)

## Documentación

- [Especificación de requisitos (SRS)](docs/SRS.md)

## Estado

En desarrollo durante el hackathon (19-20 de diciembre de 2026). Todo corre en testnet.

## Despliegue

Railway (proyecto `renova`): servicio web desde `main`, PostgreSQL y Railway Bucket. Demo en https://web-production-cd55dd7d.up.railway.app (salud: `/api/health`). Variables de entorno en `.env.example`.

## Desarrollo local

```bash
npm install
cp .env.example .env   # completar valores
npm run dev
```
