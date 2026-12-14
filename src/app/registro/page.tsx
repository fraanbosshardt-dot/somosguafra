import { cookies } from "next/headers";
import { FEATURE_COOKIE, featureIntent } from "@/lib/feature-intent";
import "@/app/nx.css";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { AuthShell } from "@/components/brand";
import { ActionForm, PasswordStrength, Submit } from "@/components/forms";
import { signupAction } from "@/app/actions/auth";
import { getSession } from "@/lib/auth/session";
import { GoogleButton, GoogleNotice } from "@/components/google-button";

export const metadata: Metadata = {
  title: "Crear cuenta gratis",
  robots: { index: false, follow: false },
  description: "Creá tu cuenta gratis en un minuto, con tu correo o con Google. Sin tarjeta y sin conectar tu banco.",
  alternates: { canonical: "/registro" },
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ google?: string; pro?: string }> }) {
  const { google, pro } = await searchParams;
  if (await getSession()) redirect("/app");
  const intent = featureIntent((await cookies()).get(FEATURE_COOKIE)?.value);
  return (
    <AuthShell>
      <h1>Creá tu cuenta</h1>
      <p className="sub">¿Ya tenés cuenta? <Link className="lnk" href="/ingresar">Iniciá sesión</Link></p>
      {pro && <p className="notice b" role="status" style={{ margin: "0 0 4px" }}>Creá tu cuenta (o ingresá si ya tenés) y seguís directo a pagar Pro con Mercado Pago.</p>}
      {intent && !pro && <p className="notice" role="status">Después de crear tu cuenta y elegir tus preferencias, seguimos en {intent.label}. Los importes de la calculadora no se trasladan.</p>}
      <GoogleNotice code={google} />
      <GoogleButton desde="registro" />
      <ActionForm action={signupAction} >
        <label className="field">Nombre<input name="name" autoComplete="name" placeholder="Tu nombre" required autoFocus /></label>
        <label className="field">Correo<input name="email" type="email" autoComplete="email" placeholder="nombre@correo.com" required /></label>
        <PasswordStrength />
        <details className="auth-optional-emails"><summary>Correos opcionales (a elección)</summary>
          <label className="simtg"><input type="checkbox" name="tips"/><span>Quiero ayuda por correo para completar mi configuración y dar el primer paso.</span></label>
          <label className="simtg"><input type="checkbox" name="news"/><span>Quiero recibir novedades de Guafra que el equipo publique.</span></label>
          <p className="pub-note">Máximo un opcional por semana. Podés darte de baja en cada correo o cambiarlo en Configuración. No incluye tus saldos ni movimientos. Si elegís Google, podés configurar estas opciones después de ingresar.</p>
        </details>
        <label className="simtg">
          <input type="checkbox" name="terms" required />
          <span>Acepto los <Link className="lnk" href="/terminos" target="_blank">términos y condiciones</Link> y la <Link className="lnk" href="/privacidad" target="_blank">política de privacidad</Link>.</span>
        </label>
        <Submit className="btn pri auth-btn" pending="Creando tu cuenta…">Crear cuenta</Submit>
      </ActionForm>
      <p className="pub-note">Si entrás con Google, aceptás los <Link className="lnk" href="/terminos">términos</Link> y la <Link className="lnk" href="/privacidad">política de privacidad</Link>. Después podés activar la verificación en dos pasos con Google Authenticator, en Configuración → Seguridad.</p>
    </AuthShell>
  );
}

export const dynamic = "force-dynamic";
