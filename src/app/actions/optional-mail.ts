"use server";
import { requireAdmin, adminAudit } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { prepareNewsEmail } from "@/server/optional-mail";
import { OPTIONAL_EMAIL_SETTINGS } from "@/lib/optional-email";
import type { FormState } from "./auth";

export async function saveOptionalEmailSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin=await requireAdmin("owner");
  const value={enabled:fd.get("enabled")==="on",tips:fd.get("tips")==="on",news:fd.get("news")==="on"};
  await getDb().appSetting.upsert({where:{key:OPTIONAL_EMAIL_SETTINGS},create:{key:OPTIONAL_EMAIL_SETTINGS,value},update:{value}});
  await adminAudit(admin,"admin.optional_mail_settings",{meta:value});
  revalidatePath("/admin/comunicaciones");
  return{ok:"Configuración guardada. Solo se envía con consentimiento vigente y dentro de los límites. La pausa no afecta avisos de servicio."};
}
export async function prepareNewsEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin=await requireAdmin("owner");
  if(fd.get("confirm")!=="on")return{error:"Revisá la novedad y confirmá que querés programar el correo."};
  const id=String(fd.get("id")??"");if(!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return{error:"Novedad inválida."};
  if(!await prepareNewsEmail(getDb(),id,admin.email))return{error:"Elegí una novedad publicada en los últimos siete días. Se pueden programar hasta cinco novedades en ese período."};
  await adminAudit(admin,"admin.optional_news_prepared",{entityId:id});
  revalidatePath("/admin/comunicaciones");
  return{ok:"Novedad programada una sola vez. La tarea periódica comprueba destinatarios, consentimiento y frecuencia antes de enviar. Vuelve a intentarlo automáticamente si el proveedor falla."};
}
