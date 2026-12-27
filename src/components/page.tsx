import { ProductGuide } from "./product-guide";
import Link from "@/components/app-link";
import { SettingsNavigation } from "./settings-navigation";

export function PageHead({ crumb, title, desc, actions, toolbar, guide = true }: { crumb?: string; title: string; desc?: React.ReactNode; actions?: React.ReactNode; toolbar?: React.ReactNode; guide?: boolean }) {
  return (
    <div className="page-intro"><div className="ph">
      <div>
        {crumb && <div className="crumb">{crumb}</div>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {actions && <div className="acts">{actions}</div>}
    </div>{toolbar}{guide && <ProductGuide />}</div>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string; key: string }[]; current: string }) {
  return (
    <nav className="tabs" aria-label="Secciones">
      {items.map((t) => (
        <Link key={t.key} href={t.href} className={t.key === current ? "on" : ""} aria-current={t.key === current ? "page" : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: "pos" | "neg" }) {
  return (
    <div>
      <div className="sub" style={{ margin: 0 }}>{label}</div>
      <b className={`num ${tone ?? ""}`} style={{ fontSize: 16 }}>{value}</b>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

// Pestañas de Configuración: también llevan a Categorías, Pagos que se repiten e Importar, que salieron del menú.
export function SettingsTabs({ current, rules = true }: { current: string; rules?: boolean }) {
  const items = [
    { key: "general", label: "Perfil y preferencias", href: "/app/configuracion", group: "Tu cuenta" },
    { key: "seguridad", label: "Seguridad", href: "/app/configuracion?tab=seguridad", group: "Tu cuenta" },
    { key: "datos", label: "Tus datos", href: "/app/configuracion?tab=datos", group: "Tu cuenta" },
    { key: "categorias", label: "Categorías", href: "/app/categorias", group: "Organizá tus finanzas" },
    ...(rules ? [{ key: "recurrentes", label: "Pagos y cobros que se repiten", href: "/app/recurrentes", group: "Organizá tus finanzas" }] : []),
    { key: "importar", label: "Importar y exportar", href: "/app/importar", group: "Organizá tus finanzas" },
    { key: "funciones", label: "Funciones", href: "/app/configuracion?tab=funciones", group: "Organizá tus finanzas" },
    { key: "plan", label: "Mi plan", href: "/app/configuracion?tab=plan", group: "Plan y equipo" },
    { key: "compartir", label: "Compartir", href: "/app/configuracion?tab=compartir", group: "Plan y equipo" },
  ];
  return <SettingsNavigation current={current} items={items} />;
}

export function SettingsFrame({ current, rules, children }: { current: string; rules?: boolean; children: React.ReactNode }) {
  return <div className="settings-layout"><SettingsTabs current={current} rules={rules} /><div className="settings-content">{children}</div></div>;
}
