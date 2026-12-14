import { COMMUNICATION_CONSENT_VERSION } from "@/lib/communication-preferences";
import { getDb } from "@/lib/db";
import { ActionForm, Submit } from "./forms";
import { saveCommunicationPreferencesAction } from "@/app/actions/communications";
export async function CommunicationPreferences({userId}: {userId:string}) {
  const p = await getDb().communicationPreference.findUnique({where:{userId}});
  const current = p?.consentVersion === COMMUNICATION_CONSENT_VERSION;
  return <section className="card"><div className="chead"><div><h3>Correos opcionales</h3><p className="sub">Elegís qué recibir. Podés cambiarlo o darte de baja en cualquier momento.</p></div></div>
    {!current && <p className="notice">Los correos opcionales ahora están disponibles. Para recibirlos, elegí las opciones y guardá; las elecciones anteriores no activan envíos.</p>}
    <ActionForm action={saveCommunicationPreferencesAction} className="communication-form">
      <label className="simtg"><input type="checkbox" name="tips" defaultChecked={current && p?.tips || false} /><span>Consejos para usar somosguafra y ayuda para completar mi configuración</span></label>
      <label className="simtg"><input type="checkbox" name="news" defaultChecked={current && p?.news || false} /><span>Novedades del producto</span></label>
      <p className="sub">Al guardar autorizás únicamente las opciones marcadas. Hasta un correo opcional por semana, de lunes a viernes de 9 a 17 h (Argentina). No enviamos ofertas ni recuperación de compras. No incluimos saldos ni movimientos en estos correos. Verificación, seguridad, pagos y respuestas de soporte son avisos de servicio independientes.</p>
      <div><Submit>Guardar preferencias de correo</Submit></div>
    </ActionForm>
  </section>;
}
