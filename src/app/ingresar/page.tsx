import Link from "next/link";
import ConectarWallet from "@/components/auth/ConectarWallet";

export default function Page() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-16">
      <Link href="/" className="text-sm text-emerald-700 hover:underline">← Inicio</Link>
      <h1 className="mt-4 text-3xl font-bold">Ingresar</h1>
      <p className="mt-2 text-slate-600">
        Conecta tu wallet Stellar (red de pruebas) y firma un mensaje para comprobar que la controlas. No se envía ninguna transacción ni se mueve dinero.
      </p>
      <div className="mt-8"><ConectarWallet /></div>
    </main>
  );
}
