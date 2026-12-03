"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Brand } from "./brand";
import { AppCta, useHasSession } from "./app-cta";
import { ThemeButton } from "./theme";
import { Icon } from "./icons";

const LINKS: [string, string][] = [["funciones", "Funciones"], ["como", "Cómo funciona"], ["agro", "Para el campo"], ["planes", "Precios"], ["preguntas", "Preguntas"]];

// Barra de la parte pública: acompaña al bajar y se vuelve semitransparente.
// En la landing, los enlaces bajan suave hasta cada sección; desde otras páginas, llevan a la landing.
export function PublicNav({ logged: loggedServer }: { logged: boolean }) {
  const logged = useHasSession() || loggedServer;
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => { setMobileOpen(false); }, [path]);
  useEffect(() => {
    if (!mobileOpen) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !header.current?.contains(event.target)) setMobileOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setMobileOpen(false); menuButton.current?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [mobileOpen]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Si se llega con #seccion desde otra página, baja suave al cargar.
  useEffect(() => {
    if (path !== "/" || !location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) el.scrollIntoView({ behavior: "instant", block: "start" });
  }, [path]);
  const go = (id: string) => (e: React.MouseEvent) => {
    if (path !== "/") return; // otra página: navega a /#id
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  };
  return (
    <header ref={header} className={`lp-nav ${scrolled ? "scrolled" : ""}`}>
      <div className="lp-w lp-navin">
        <Brand />
        <nav className="lp-links" aria-label="Secciones">
          {LINKS.map(([id, label]) => <Link key={id} href={`/#${id}`} onClick={go(id)} scroll={false}>{label}</Link>)}
        </nav>
        <div className="lp-cta-top"><ThemeButton />{logged ? <AppCta className="btn pri lp-auth-desktop" label="Crear cuenta" logged navigation /> : <><a className="btn ghost lp-auth-desktop" href="/ingresar">Ingresar</a><a className="btn pri lp-auth-desktop" href="/registro">Crear cuenta</a></>}
          <button ref={menuButton} type="button" className="ibtn lp-mobile-toggle" aria-label={mobileOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={mobileOpen} aria-controls={menuId} onClick={() => setMobileOpen(!mobileOpen)}><Icon name={mobileOpen ? "close" : "menu"} /></button>
        </div>
      </div>
      {mobileOpen && <nav id={menuId} className="lp-mobile-menu" aria-label="Menú del sitio" onClick={() => setMobileOpen(false)}>
        <div className="lp-mobile-sections">{LINKS.map(([id, label]) => <Link key={id} href={`/#${id}`} onClick={go(id)} scroll={false}>{label}</Link>)}</div>
        <div className="lp-mobile-account">{logged ? <AppCta className="btn pri" label="Crear cuenta" logged navigation /> : <><Link className="btn" href="/ingresar">Ingresar</Link><Link className="btn pri" href="/registro">Crear cuenta</Link></>}</div>
      </nav>}
    </header>
  );
}
