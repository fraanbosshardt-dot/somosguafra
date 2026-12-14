import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { can } from "@/server/admin-team";
import { getDb } from "@/lib/db";
import { growthCampaigns } from "@/server/growth";
import { growthReport } from "@/server/growth-report";
import { acquisitionCost, campaignUrl } from "@/lib/growth";
import { SITE } from "@/lib/seo";
import { todayIn } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { ActionForm, Submit } from "@/components/forms";
import { ShareLink } from "@/components/referral";
import { PageHead } from "@/components/page";
import { createCampaignAction, campaignSpendAction } from "@/app/actions/growth";

export const metadata = { title: "Crecimiento" };
export default async function GrowthPage() {
  const admin = await requireAdmin("operations");
  const [campaigns, rows] = await Promise.all([growthCampaigns(), growthReport(getDb(), todayIn("America/Argentina/Buenos_Aires").toISOString().slice(0,10))]);
  const cost = (spend: number, n: number) => { const value = acquisitionCost(spend,n); return value === null ? "Sin conversiones" : formatMoney(value,"ARS"); };
  return <>
    <PageHead title="Crecimiento" desc="Qué enlaces traen registros, uso y clientes. Medición propia y opcional, sin campañas de correo." />
    <div className="notice">Solo se mide a quienes aceptan. Los resultados empiezan con esta función; no reconstruyen campañas anteriores ni representan todo el tráfico. Las visitas generales siguen en Vercel Analytics.</div>
    <div className="acts"><Link className="btn" href="/admin#panel-clientes">Ver activación y retención general</Link><Link className="btn" href="/admin/usuarios">Ver clientes y referidos</Link></div>
    {can(admin.role,"owner") && <details className="card"><summary>Crear un enlace de campaña</summary><p className="sub">Usá un código distinto por publicación. No incluyas nombres, correos ni información privada. Hasta 100 campañas.</p><ActionForm action={createCampaignAction} className="growth-form">
      <label className="field">Nombre interno<input name="name" required maxLength={80} placeholder="Video de presupuesto · diciembre" /></label>
      <label className="field">Código del enlace<input name="code" required pattern="[a-z0-9][a-z0-9-]{2,47}" maxLength={48} placeholder="instagram-presupuesto-dic" /></label>
      <label className="field">Origen<select name="source"><option value="instagram">Instagram</option><option value="google">Google</option><option value="referidos">Referidos</option><option value="otros">Otros</option></select></label>
      <label className="field">Medio<select name="medium"><option value="organic">Orgánico</option><option value="paid">Publicidad paga</option><option value="referral">Recomendación</option></select></label>
      <label className="field">Destino<select name="path"><option value="/">Landing</option><option value="/herramientas">Herramientas</option><option value="/herramientas/cuotas">Cuotas</option><option value="/herramientas/presupuesto-50-30-20">Presupuesto</option><option value="/herramientas/fondo-de-emergencia">Fondo de emergencia</option><option value="/productores">Productores</option><option value="/guias">Guías</option></select></label>
      <div className="acts"><Submit>Crear enlace</Submit></div>
    </ActionForm></details>}
    {!campaigns.length && <div className="card"><h2>Todavía no hay campañas</h2><p>Creá un enlace para tu próxima publicación. Podrás comparar su recorrido cuando haya visitas con consentimiento.</p></div>}
    <div className="growth-campaigns">{campaigns.map(c => {
      const row = rows.find(r=>r.code===c.code);
      const n = (key: keyof Omit<NonNullable<typeof row>,"code">) => Number(row?.[key] ?? 0);
      return <section className="card" key={c.code}><div className="chead"><div><h2>{c.name}</h2><p className="sub">{({instagram:"Instagram",google:"Google",referidos:"Referidos",otros:"Otros"})[c.source]} · {({organic:"Orgánico",paid:"Publicidad paga",referral:"Recomendación"})[c.medium]} · {c.code}</p></div></div>
        <div className="growth-stats">{[["Visitas aceptadas",n("visits")],["Registros",n("signups")],["Primera acción",n("activated")],["Iniciaron trial",n("trial")],["Clientes pagos",n("paid")],["Retorno día 7",n("eligible7") ? `${n("returned7")} de ${n("eligible7")}` : "Cohorte pendiente"]].map(([label,value])=><div key={label}><span className="sub">{label}</span><b>{value}</b></div>)}</div>
        <details><summary>Enlace y costos</summary><ShareLink label="Enlace de campaña" url={campaignUrl(SITE.url,c)} text="Organizá tus finanzas con Somos Guafra" />
          <p>Inversión acumulada: <b>{formatMoney(c.spend,"ARS")}</b></p><p>Costo por usuario activado: <b>{cost(c.spend,n("activated"))}</b> · CAC observado: <b>{cost(c.spend,n("paid"))}</b></p>
          {can(admin.role,"owner")&&<ActionForm action={campaignSpendAction} className="growth-spend"><input type="hidden" name="code" value={c.code}/><label className="field">Inversión total acumulada (ARS)<input name="spend" inputMode="decimal" defaultValue={String(c.spend)} required /></label><Submit>Guardar inversión</Submit></ActionForm>}
        </details>
      </section>;
    })}</div>
    <details className="card"><summary>Cómo interpretar estos datos</summary><p>Visitas aceptadas: identificadores de navegador que dieron permiso, deduplicados durante 30 días; no son personas verificadas. La primera campaña aceptada recibe el registro nuevo. Un inicio de sesión de una cuenta existente no cuenta como registro.</p><p>Primera acción: al menos un movimiento en un espacio propio no excluido. Trial: tiene fecha de prueba registrada. Cliente pago: al menos un cobro aprobado con importe superior a lo devuelto; no incluye intentos pendientes ni Pro regalado. Los clientes con devolución total o contracargo dejan de contar como pagos.</p><p>Retorno día 7: uso de la app exactamente siete días después del registro, con fecha de Argentina; solo incluye cohortes cuyo día 7 terminó. Una persona cuenta una vez por campaña. Se excluyen usuarios eliminados y espacios internos de las conversiones.</p><p>Los costos dividen la inversión acumulada manual por conversiones observadas. El consentimiento puede dejar conversiones sin atribuir: no es un CAC completo ni una conciliación contable. No se suman monedas. Los referidos con recompensa siguen usando el programa existente; un enlace de campaña no concede premios.</p></details>
  </>;
}
