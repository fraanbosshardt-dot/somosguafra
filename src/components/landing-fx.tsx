"use client";
import { useEffect, useRef } from "react";

// Número fijo, sin animación.
export function CountUp({ to, prefix = "$ " }: { to: number; prefix?: string }) {
  return <>{prefix}{to.toLocaleString("es-AR")}</>;
}

// Aparición suave al bajar. Solo esconde lo que está más abajo de la pantalla al cargar,
// así nada queda oculto sin JavaScript ni para los buscadores. Además del observador,
// revisa en cada scroll y al cambiar el tamaño: si el observador falla, igual aparece.
const pending = new Set<HTMLElement>();
let listening = false;
function show(el: HTMLElement) { el.classList.remove("pre"); el.classList.add("in"); pending.delete(el); }
function check() {
  const h = window.innerHeight;
  // Leer geometría antes de mutar clases evita alternar layout/escritura por elemento.
  const visible = [...pending].filter(el => el.getBoundingClientRect().top < h * 0.92);
  visible.forEach(show);
  if (!pending.size && listening) { window.removeEventListener("scroll", check); window.removeEventListener("resize", check); listening = false; }
}

export function Reveal({ children, className = "", as: Tag = "div", style, tilt }: { children: React.ReactNode; className?: string; as?: "div" | "h2" | "li" | "details"; style?: React.CSSProperties; tilt?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    // El CSS móvil ya anima la entrada con view-timeline; no duplicar ese trabajo.
    if (window.matchMedia("(prefers-reduced-motion: reduce), (max-width: 900px), (pointer: coarse)").matches) return;
    if (!el || el.getBoundingClientRect().top < window.innerHeight * 0.9) return;
    el.classList.add("pre");
    pending.add(el);
    if (!listening) { window.addEventListener("scroll", check, { passive: true }); window.addEventListener("resize", check); listening = true; }
    let io: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { show(el); io?.disconnect(); } }), { threshold: 0.15, rootMargin: "0px 0px -8% 0px" });
      io.observe(el);
    }
    return () => { io?.disconnect(); pending.delete(el); };
  }, []);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return <Tag ref={ref as any} className={"rv " + className} style={style} data-tilt={tilt ? "" : undefined}>{children}</Tag>;
}

export function ScrollTo({ id, children }: { id: string; children: React.ReactNode }) {
  return <button type="button" onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "auto" })}>{children}</button>;
}
