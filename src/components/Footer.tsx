import Image from "next/image";

/** Pie común: la fundación, el aviso de testnet y los enlaces públicos. */
export default function Footer() {
  return (
    <footer className="mt-16 border-t border-emerald-200 bg-crema/60 px-6 py-8 print:hidden">
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex items-center gap-4">
          <Image src="/logo-reciclando-sonrisas.png" alt="Reciclando Sonrisas" width={600} height={153} className="h-10 w-auto" />
          <p className="max-w-xs text-xs text-slate-700">Renova es un programa de Reciclando Sonrisas: de la capacitación al financiamiento de organizaciones comunitarias del Atlántico.</p>
        </div>
        <p className="max-w-xs text-xs text-slate-600">Todo corre en la red de pruebas (testnet) de Stellar con USDC de prueba. No se mueve dinero real.</p>
      </div>
    </footer>
  );
}
