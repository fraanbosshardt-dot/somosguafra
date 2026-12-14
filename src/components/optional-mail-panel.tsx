import { getDb } from "@/lib/db";
import { COMMUNICATION_CONSENT_VERSION } from "@/lib/communication-preferences";
import { optionalEmailSettings } from "@/server/optional-mail";
import { saveOptionalEmailSettingsAction, prepareNewsEmailAction } from "@/app/actions/optional-mail";
import { ActionForm, Submit } from "./forms";
import { fmtDate } from "@/lib/dates";

export async function OptionalMailPanel({owner}:{owner:boolean}) {
  const db=getDb(),now=new Date(),since=new Date(now.getTime()-7*864e5);
  const [settings,tips,newsCount,queued,sent,suppressed,uncertain,news,campaigns]=await Promise.all([
    optionalEmailSettings(db),
    db.communicationPreference.count({where:{consentVersion:COMMUNICATION_CONSENT_VERSION,tips:true,user:{deletedAt:null,suspendedAt:null,emailVerified:{not:null},memberships:{some:{role:"OWNER",workspace:{excludeFromMetrics:false}}}}}}),
    db.communicationPreference.count({where:{consentVersion:COMMUNICATION_CONSENT_VERSION,news:true,user:{deletedAt:null,suspendedAt:null,emailVerified:{not:null},memberships:{some:{role:"OWNER",workspace:{excludeFromMetrics:false}}}}}}),
    db.emailOutbox.count({where:{purpose:"marketing",deliveryState:{in:["queued","sending"]}}}),
    db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"sent",sentAt:{gte:since}}}),
    db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"suppressed"}}),
    db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"uncertain"}}),
    db.productNews.findMany({where:{publishedAt:{gte:since}},orderBy:{publishedAt:"desc"},take:10}),
    db.emailCampaign.findMany({where:{audience:{startsWith:"news:"},createdAt:{gte:since}},select:{audience:true},take:100}),
  ]);
  return <div className="optional-mail-panel">
    <section className="card"><div className="chead"><h3>Correos opcionales</h3><span className={`pill ${settings.enabled?"g":"a"}`}>{settings.enabled?"Habilitados con consentimiento":"En pausa"}</span></div>
      <p>Ayuda para terminar la configuración después de 24 horas y un primer uso sencillo después de 48 horas de completar la bienvenida, si todavía no hay movimientos. Cada ayuda se envía una sola vez. Las novedades se programan abajo.</p>
      <p className="sub">Máximo un opcional por semana por persona y diez por día en total. Lunes a viernes, de 9 a 17 h (Argentina), sujeto a la ejecución de la tarea periódica y al proveedor. Las elecciones anteriores requieren confirmarse otra vez en Configuración. No se activan ofertas, inactividad ni recuperación de compras.</p>
      <div className="optional-mail-stats"><div><b>{tips}</b><span>Con permiso para consejos</span></div><div><b>{newsCount}</b><span>Con permiso para novedades</span></div><div><b>{queued}</b><span>En cola</span></div><div><b>{sent}</b><span>Aceptados por Resend · 7 días</span></div></div>
      <p className="sub">{suppressed} suprimidos por cambios de estado o preferencias · {uncertain} con entrega incierta para revisión. Aceptado por el proveedor no garantiza entrega en la bandeja.</p>
      {owner&&<ActionForm action={saveOptionalEmailSettingsAction} className="optional-mail-settings">
        <label className="simtg"><input type="checkbox" name="enabled" defaultChecked={settings.enabled}/><span>Habilitar envíos opcionales</span></label>
        <label className="simtg"><input type="checkbox" name="tips" defaultChecked={settings.tips}/><span>Ayuda para empezar y primer uso</span></label>
        <label className="simtg"><input type="checkbox" name="news" defaultChecked={settings.news}/><span>Novedades programadas por el equipo</span></label>
        <div><Submit>Guardar configuración de envíos</Submit></div>
      </ActionForm>}
    </section>
    <section className="card"><h3>Enviar una novedad publicada</h3><p className="sub">Publicá primero la novedad en la pestaña Novedades. Revisá su contenido acá y programala: no se mandan todas las publicaciones automáticamente ni novedades históricas. Solo quienes ya habían aceptado novedades al programarla pueden recibirla.</p>
      {!news.length&&<p>No hay novedades de los últimos siete días para programar.</p>}
      {news.map(n=><details className="optional-news" key={n.id}><summary>{n.title} · {fmtDate(n.publishedAt)}{campaigns.some(c=>c.audience===`news:${n.id}`)?" · Programada":""}</summary><p style={{whiteSpace:"pre-wrap"}}>{n.body}</p>
        {owner&&!campaigns.some(c=>c.audience===`news:${n.id}`)&&<ActionForm action={prepareNewsEmailAction}><input type="hidden" name="id" value={n.id}/><label className="simtg"><input type="checkbox" name="confirm" required/><span>Revisé el texto y quiero enviarlo a quienes aceptaron novedades, respetando los límites.</span></label><div className="acts"><Submit>Programar correo de novedad</Submit></div></ActionForm>}
      </details>)}
    </section>
  </div>;
}
