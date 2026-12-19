// Enlaces al explorador público de Stellar (solo testnet en el MVP).
const BASE = "https://stellar.expert/explorer/testnet";

export const urlTx = (hash: string) => `${BASE}/tx/${encodeURIComponent(hash)}`;
export const urlContrato = (id: string) => `${BASE}/contract/${encodeURIComponent(id)}`;
