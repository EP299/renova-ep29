# Renova

Plataforma para llevar a una organización comunitaria del Atlántico **de la capacitación al financiamiento**, con cada donación protegida en un escrow y verificable en la blockchain. Proyecto del reto *Renova · Bloque Solidario* (QuillaBlocks × Reciclando Sonrisas).

## Cómo funciona

1. **Fortalecimiento:** Reciclando Sonrisas marca los cursos completados por cada grupo beneficiario.
2. **Habilitación:** al completar todos los cursos, el grupo recibe el **Sello Renova**, un activo en Stellar que cualquiera puede verificar.
3. **Campaña:** el grupo propone su proyecto (meta, presupuesto, entregables e hitos de pago) y la fundación lo aprueba.
4. **Donación protegida:** los aportes quedan en un escrow y se liberan por hito cuando el grupo sube evidencia y la fundación la aprueba.
5. **Transparencia:** donantes y fundación ven cuánto entró, cuánto se liberó y con qué evidencia.

Ningún dato personal va a la blockchain: solo direcciones de wallet, montos, hashes de evidencia y el sello.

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
