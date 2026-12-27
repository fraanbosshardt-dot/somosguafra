"use client";
// Barrita arriba mientras llega la próxima pantalla: el toque se siente al instante aunque la conexión sea lenta.
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function NavProgress() {
  const here = `${usePathname()}?${useSearchParams()}`;
  const [busy, setBusy] = useState(false);
  useEffect(() => { setBusy(false); }, [here]);
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented && !(e.target as Element).closest?.("a")) return;
      const a = (e.target as Element).closest?.("a");
      if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const to = new URL(a.href, location.href);
      if (to.origin !== location.origin || !to.pathname.startsWith("/app") || to.pathname + to.search === location.pathname + location.search) return;
      if (/^\/app\/(exportar|configuracion\/mis-datos)/.test(to.pathname)) return; // descargas: no cambian de pantalla
      setBusy(true);
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, []);
  // Si algo cancela la navegación, no queda prendida para siempre.
  useEffect(() => { if (!busy) return; const t = setTimeout(() => setBusy(false), 10_000); return () => clearTimeout(t); }, [busy]);
  return busy ? <div className="nav-progress" role="progressbar" aria-label="Cargando la pantalla" /> : null;
}
