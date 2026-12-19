"use client";

export default function LogoutButton() {
  async function salir() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.assign("/");
  }
  return (
    <button onClick={salir} className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50">
      Salir
    </button>
  );
}
