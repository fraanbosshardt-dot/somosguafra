import Link from "next/link";
import { Brand } from "@/components/brand";

// Página de "no encontrada": centrada, con el logo y salidas claras (inicio, herramientas, ayuda).
export default function NotFound() {
  return (
    <main className="nf-main">
      <div className="nf-card">
        <Brand />
        <p className="nf-code" aria-hidden="true">404</p>
        <h1>No encontramos esta página</h1>
        <p className="nf-sub">Puede que el enlace esté mal o que la página ya no exista.</p>
        <div className="nf-actions">
          <Link className="btn pri" href="/">Ir al inicio</Link>
          <Link className="btn" href="/herramientas">Ver herramientas gratis</Link>
        </div>
        <p className="nf-help">¿Necesitás ayuda? <Link href="/contacto">Escribinos</Link>.</p>
      </div>
    </main>
  );
}
