"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { GROWTH_CONSENT } from "@/lib/growth-keys";

export function AcquisitionConsent({ settings = false }: { settings?: boolean }) {
  const [campaign, setCampaign] = useState<string | null>(null);
  const [visible, setVisible] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let canceled = false;
    const code = new URLSearchParams(window.location.search).get("utm_campaign");
    if (code && /^[a-z0-9][a-z0-9-]{2,47}$/.test(code)) {
      const preference = document.cookie.split("; ").find(c => c.startsWith(`${GROWTH_CONSENT}=`))?.split("=")[1];
      if (!preference) {
        // Consulta pública de elegibilidad, sin registrar visitas ni crear cookies.
        fetch(`/api/crecimiento?campana=${encodeURIComponent(code)}`).then(r=>r.ok).then(valid=>{
          if (valid && !canceled) { setCampaign(code); setVisible(true); }
        }).catch(()=>{});
      }
    }
    return ()=>{canceled=true;};
  }, []);
  if (!visible) return null;
  async function choose(consent: boolean) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/crecimiento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ consent, campaign }) });
      if (!response.ok) throw Error();
      if (settings) setMessage("Preferencia guardada. Esto no modifica tus comunicaciones ni tu cuenta."); else setVisible(false);
    } catch { setMessage("No pudimos guardar la preferencia. No se habilitó ninguna medición nueva."); }
    finally { setBusy(false); }
  }
  return <aside className="acquisition-consent" aria-label="Medición opcional de campañas">
    <div><b>Medición opcional</b><p>Podés permitir que relacionemos este enlace con tu registro y uso de Guafra para mejorar nuestras publicaciones. No incluye importes ni conceptos financieros. <Link href="/cookies">Ver detalles</Link>.</p></div>
    <div className="acquisition-actions">{campaign && <button className="ws-btn" disabled={busy} onClick={() => choose(true)}>Permitir</button>}<button className="ws-btn" disabled={busy} onClick={() => choose(false)}>{settings ? "Desactivar medición" : "Ahora no"}</button></div>
    {message && <p role="status">{message}</p>}
  </aside>;
}
