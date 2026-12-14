import { pageMetadata } from "@/lib/seo";
import { SupportGuide } from "@/components/support-guide";
import Link from "next/link";
import type { Metadata } from "next";
import { PublicShell, Breadcrumbs } from "@/components/public-shell";
import { jsonLd, organizationLd } from "@/lib/seo";
import { getSession } from "@/lib/auth/session";
import { BRAND } from "@/lib/brand";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = pageMetadata({
  title: "Contacto",
  description: `Escribile al equipo de ${BRAND.name}: soporte, planes y pagos, arrepentimiento, privacidad, reclamos, prensa y alianzas. Recibís un número de caso y un aviso por correo cuando respondemos.`,
  alternates: { canonical: "/contacto" },
});

const check = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>;

export default async function Contact({ searchParams }: { searchParams: Promise<{ area?: string; gestion?: string }> }) {
  const { area = "soporte", gestion } = await searchParams;
  const session = await getSession().catch(() => null);
  return (
    <PublicShell logged={!!session}>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(organizationLd())} />
      <section className="ws-hero">
        <div className="ws-w">
          <Breadcrumbs items={[["Inicio", "/"], ["Contacto"]]} />
          <p className="ws-eyebrow">Contacto</p>
          <h1 className="ws-h1">Hablemos. <em>Te respondemos rápido.</em></h1>
          <p className="ws-lead">Elegí el área y contanos. Recibís un número de caso y te avisamos por correo cuando respondemos, para que sigas la conversación en la web. La atención es 100% en línea.</p>
        </div>
      </section>
      <section className="ws-w" style={{ paddingBottom: "clamp(64px,8vw,112px)" }}>
        <div className="ws-contact">
          <ContactForm cancellation={gestion === "baja"} area={gestion === "baja" ? "pagos" : area} email={session?.user.email ?? ""} name={session?.user.name ?? ""} />
          <aside className="ws-aside">
            <SupportGuide />
            <div className="ws-card">
              <h3>Lo que tenés que saber</h3>
              <p><b>Atención al cliente, soporte y reclamos:</b> {BRAND.supportHours}. Podés enviar tu consulta en cualquier momento.</p>
              <ul className="ws-list">
                <li>{check}<span>Respondemos en menos de 48 horas hábiles.</span></li>
                <li>{check}<span>Nunca te vamos a pedir tu contraseña ni la clave del banco.</span></li>
                <li>{check}<span>Si contrataste Pro, tenés 10 días para arrepentirte. <Link href="/contacto?area=arrepentimiento">Pedirlo acá</Link>.</span></li>
              </ul>
            </div>

            <div className="ws-card">
              <h3>¿Algo no salió bien?</h3>
              <p>Dejanos tu reclamo en el área Reclamos. También podés acudir a <a href={BRAND.consumerUrl} target="_blank" rel="noopener noreferrer">Defensa del Consumidor</a>.</p>
            </div>
          </aside>
        </div>
      </section>
    </PublicShell>
  );
}
