import { randomUUID } from "node:crypto";
import { Prisma, type EmailOutbox } from "@/generated/prisma/client";
import type { Db } from "./ledger";
import { COMMUNICATION_CONSENT_VERSION, unsubscribeToken } from "@/lib/communication-preferences";
import { DEFAULT_OPTIONAL_EMAIL, OPTIONAL_EMAIL_SETTINGS, OPTIONAL_EMAIL_DAILY_LIMIT, OPTIONAL_EMAIL_WEEK_MS, optionalEmailHours, optionalEmailKind } from "@/lib/optional-email";
import { renderEmail, emailBrandText, type EmailContent } from "@/lib/email-template";

export async function optionalEmailSettings(db: Db) {
  const setting = await db.appSetting.findUnique({ where: { key: OPTIONAL_EMAIL_SETTINGS } });
  const raw = setting?.value as Record<string, unknown> | null;
  return { ...DEFAULT_OPTIONAL_EMAIL, ...Object.fromEntries(Object.keys(DEFAULT_OPTIONAL_EMAIL).flatMap(k=>typeof raw?.[k]==="boolean" ? [[k,raw[k]]] : [])) };
}
const businessOwner = { role: "OWNER" as const, workspace: { excludeFromMetrics: false } };
const bodyFor = (kind: "setup" | "first-use") => kind === "setup"
  ? { subject: "Tu próximo paso para empezar · somosguafra", text: "Podés terminar de preparar tu espacio en pocos pasos: elegí cómo querés organizar tus finanzas y, si te sirve, agregá tu primera cuenta. No necesitás conectar tu banco ni compartir sus claves.\n\nPodés dejar los datos opcionales para después. Si necesitás ayuda, abrí el chat Guafra y el equipo podrá acompañarte.", path: "/bienvenida", label: "Continuar mi configuración" }
  : { subject: "Empezá con un movimiento sencillo · somosguafra", text: "Tu espacio ya está preparado. Podés empezar cargando una cuenta con su saldo actual y anotando un ingreso o un gasto que ya ocurrió.\n\nLo que todavía falta pagar o cobrar va en Próximos pagos y cobros. Las guías de cada pantalla y el chat Guafra te ayudan a distinguirlo. Todo lo que registrás queda en tu espacio: no hacemos operaciones en tu banco.", path: "/app", label: "Abrir mi espacio" };

// Todos los criterios se vuelven a comprobar al enviar; una fila de cola no autoriza un correo.
export async function optionalRecipient(db: Db, key: string, now = new Date(), alreadyQueued = false) {
  const event = optionalEmailKind(key);
  if (!event) return null;
  const settings = await optionalEmailSettings(db);
  if (!settings.enabled || (event.kind === "news" ? !settings.news : !settings.tips)) return null;
  const user = await db.user.findFirst({ where: { id: event.userId, deletedAt: null, suspendedAt: null, emailVerified: { not: null },
    communicationPreference: { consentVersion: COMMUNICATION_CONSENT_VERSION, ...(event.kind === "news" ? {news:true} : {tips:true}) }, memberships: { some: businessOwner } },
    include: { communicationPreference: true } });
  if (!user) return null;
  const owned = { userId: user.id, role: "OWNER" as const, workspace: { excludeFromMetrics: false } };
  let content: { subject: string; text: string; path: string; label: string };
  if (event.kind === "setup") {
    if (user.createdAt > new Date(now.getTime()-864e5) || user.createdAt < new Date(now.getTime()-14*864e5)) return null;
    if (!await db.membership.count({ where: { ...owned, workspace: { excludeFromMetrics:false, onboardedAt:null } } })) return null;
    content = bodyFor("setup");
  } else if (event.kind === "first-use") {
    if (user.createdAt < new Date(now.getTime()-30*864e5)) return null;
    if (!await db.membership.count({ where: { ...owned, workspace: { excludeFromMetrics:false, onboardedAt:{lte:new Date(now.getTime()-2*864e5)} } } })) return null;
    if (await db.transaction.count({ where: { workspace: { excludeFromMetrics:false, members: { some: { userId:user.id,role:"OWNER" } } } } })) return null;
    content = bodyFor("first-use");
  } else {
    const [news, campaign] = await Promise.all([db.productNews.findUnique({where:{id:event.newsId!}}), db.emailCampaign.findUnique({where:{id:`news-${event.newsId}`}})]);
    if (!news || !campaign || campaign.audience!==`news:${news.id}` || campaign.createdAt < new Date(now.getTime()-7*864e5) || user.createdAt>campaign.createdAt || (!alreadyQueued && user.communicationPreference!.updatedAt>campaign.createdAt)) return null;
    if (news.title!==campaign.subject || news.body!==campaign.body) return null;
    content = {subject:news.title,text:news.body,path:"/novedades",label:"Ver la novedad"};
  }
  return { user, content, event };
}

async function queueFor(db: Db, userId: string, kind: "setup" | "first-use" | "news", now: Date, newsId?: string) {
  const key = `marketing/${userId}/${kind}${newsId ? `/${newsId}` : ""}`;
  const recipient = await optionalRecipient(db,key,now);
  if (!recipient) return false;
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`optional-mail:${userId}`}))`;
    const preference=await tx.communicationPreference.findUnique({where:{userId}});
    if(!preference || preference.consentVersion!==COMMUNICATION_CONSENT_VERSION || preference.updatedAt.getTime()!==recipient.user.communicationPreference!.updatedAt.getTime() || (kind==="news"?!preference.news:!preference.tips))return false;
    if (await tx.emailOutbox.findUnique({where:{dedupeKey:key}})) return false;
    if (await tx.emailOutbox.count({where:{to:recipient.user.email,purpose:"marketing",OR:[{deliveryState:{in:["queued","sending","uncertain"]}},{sentAt:{gte:new Date(now.getTime()-OPTIONAL_EMAIL_WEEK_MS)}}]}})) return false;
    await tx.emailOutbox.create({data:{dedupeKey:key,purpose:"marketing",to:recipient.user.email,subject:recipient.content.subject,text:recipient.content.text,createdAt:now,nextAttemptAt:now}});
    return true;
  });
}

export async function queueOptionalEmails(db: Db, now = new Date(), deadline=Date.now()+10_000) {
  const settings = await optionalEmailSettings(db);
  if (!settings.enabled) return 0;
  let queued=0;
  const available = Prisma.sql`NOT EXISTS (SELECT 1 FROM "EmailOutbox" recent WHERE recent."to"=u.email AND recent.purpose='marketing' AND (recent."deliveryState" IN ('queued','sending','uncertain') OR recent."sentAt">=${new Date(now.getTime()-OPTIONAL_EMAIL_WEEK_MS)}))`;

  // NOT EXISTS mantiene el avance sin volver a recorrer siempre las primeras personas.
  if (settings.tips) for (const kind of ["setup","first-use"] as const) {
    if(Date.now()>=deadline)break;
    const candidates = await db.$queryRaw<{id:string}[]>(Prisma.sql`
      SELECT u.id FROM "User" u JOIN "CommunicationPreference" p ON p."userId"=u.id
      WHERE u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND u."emailVerified" IS NOT NULL
      AND p.tips=true AND p."consentVersion"=${COMMUNICATION_CONSENT_VERSION}
      AND ${available}
      AND u."createdAt">=${new Date(now.getTime()-(kind==="setup"?14:30)*864e5)}
      AND NOT EXISTS (SELECT 1 FROM "EmailOutbox" e WHERE e."dedupeKey"='marketing/'||u.id||'/'||${kind})
      AND EXISTS (SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId"
        WHERE m."userId"=u.id AND m.role='OWNER' AND NOT w."excludeFromMetrics"
        AND ${kind === "setup" ? Prisma.sql`w."onboardedAt" IS NULL AND u."createdAt"<=${new Date(now.getTime()-864e5)}` : Prisma.sql`w."onboardedAt"<=${new Date(now.getTime()-2*864e5)} AND NOT EXISTS (SELECT 1 FROM "Membership" om JOIN "Workspace" ow ON ow.id=om."workspaceId" JOIN "Transaction" t ON t."workspaceId"=ow.id WHERE om."userId"=u.id AND om.role='OWNER' AND NOT ow."excludeFromMetrics")`})
      ORDER BY p."updatedAt",u.id LIMIT 40`);
    for (const user of candidates) { if(Date.now()>=deadline)break; if(await queueFor(db,user.id,kind,now)) queued++; }
  }
  if (settings.news) {
    const campaigns = await db.emailCampaign.findMany({where:{audience:{startsWith:"news:"},createdAt:{gte:new Date(now.getTime()-7*864e5)}},orderBy:{createdAt:"asc"},take:5});
    for (const campaign of campaigns) {
      if(Date.now()>=deadline)break;
      const newsId=campaign.audience.slice(5);
      const users=await db.$queryRaw<{id:string}[]>(Prisma.sql`SELECT u.id FROM "User" u JOIN "CommunicationPreference" p ON p."userId"=u.id
        WHERE u."deletedAt" IS NULL AND u."suspendedAt" IS NULL AND u."emailVerified" IS NOT NULL
        AND ${available}
        AND p.news=true AND p."consentVersion"=${COMMUNICATION_CONSENT_VERSION} AND p."updatedAt"<=${campaign.createdAt} AND u."createdAt"<=${campaign.createdAt}
        AND NOT EXISTS (SELECT 1 FROM "EmailOutbox" e WHERE e."dedupeKey"='marketing/'||u.id||'/news/'||${newsId})
        AND EXISTS (SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId" WHERE m."userId"=u.id AND m.role='OWNER' AND NOT w."excludeFromMetrics")
        ORDER BY u.id LIMIT 40`);
      for (const user of users) { if(Date.now()>=deadline)break; if(await queueFor(db,user.id,"news",now,newsId)) queued++; }
    }
  }
  return queued;
}

export async function prepareNewsEmail(db: Db, newsId: string, adminEmail: string, now = new Date()) {
  const news=await db.productNews.findUnique({where:{id:newsId}});
  if (!news || news.publishedAt < new Date(now.getTime()-7*864e5)) return false;
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'optional-news-preparation'}))`;
    if(await tx.emailCampaign.findUnique({where:{id:`news-${news.id}`}}))return true;
    if(await tx.emailCampaign.count({where:{audience:{startsWith:"news:"},createdAt:{gte:new Date(now.getTime()-7*864e5)}}})>=5)return false;
    await tx.emailCampaign.create({data:{id:`news-${news.id}`,audience:`news:${news.id}`,subject:news.title,body:news.body,createdBy:adminEmail,createdAt:now}});
    return true;
  });
}

export async function drainOptionalEmails(db: Db, now = new Date(), timeBudgetMs=10_000) {
  if (!process.env.RESEND_API_KEY || !optionalEmailHours(now)) return 0;
  const settings=await optionalEmailSettings(db); if(!settings.enabled)return 0;
  const deadline=Date.now()+timeBudgetMs;
  const utcDay=new Date(now.toISOString().slice(0,10)+"T00:00:00Z");
  const sentToday=await db.auditLog.count({where:{action:"optional-email.dispatch",createdAt:{gte:utcDay}}});
  const allowance=Math.max(0,OPTIONAL_EMAIL_DAILY_LIMIT-sentToday);if(!allowance)return 0;
  const rows=await db.emailOutbox.findMany({where:{purpose:"marketing",sentAt:null,deliveryState:{in:["queued","sending"]},nextAttemptAt:{lte:now}},orderBy:{createdAt:"asc"},take:Math.min(20,allowance)});
  let sent=0;
  for(const row of rows){
    if(Date.now()>=deadline)break;
    const token=randomUUID();
    const lease=await db.emailOutbox.updateMany({where:{id:row.id,sentAt:null,deliveryState:{in:["queued","sending"]},nextAttemptAt:{lte:now}},data:{deliveryState:"sending",deliveryToken:token,firstAttemptAt:row.firstAttemptAt??now,nextAttemptAt:new Date(now.getTime()+60_000),attempts:{increment:1}}});
    if(!lease.count)continue;
    const claim={id:row.id,deliveryState:"sending",deliveryToken:token};
    const first=row.firstAttemptAt??(row.attempts?row.createdAt:now);
    if(now.getTime()-first.getTime()>=20*3600_000){await db.emailOutbox.updateMany({where:claim,data:{deliveryState:"uncertain",deliveryToken:null,lastError:"delivery-uncertain-manual-review"}});continue;}
    const recipient=await optionalRecipient(db,row.dedupeKey,now,true);
    if(!recipient || recipient.user.email!==row.to || recipient.content.subject!==row.subject || recipient.content.text!==row.text){await db.emailOutbox.updateMany({where:claim,data:{deliveryState:"suppressed",deliveryToken:null,lastError:"optional-state-or-consent-changed"}});continue;}
    const last=await db.emailOutbox.findFirst({where:{id:{not:row.id},to:row.to,purpose:"marketing",sentAt:{gte:new Date(now.getTime()-OPTIONAL_EMAIL_WEEK_MS)}},orderBy:{sentAt:"desc"}});
    if(last){await db.emailOutbox.updateMany({where:claim,data:{deliveryState:"queued",deliveryToken:null,nextAttemptAt:new Date(last.sentAt!.getTime()+OPTIONAL_EMAIL_WEEK_MS)}});continue;}
    if(!await db.emailOutbox.count({where:claim}))continue;
    await db.auditLog.create({data:{action:"optional-email.dispatch",entityId:row.id,createdAt:now,meta:{kind:recipient.event.kind}}});
    const result=await deliverOptional(row,recipient,deadline);
    if(result.sent){await db.emailOutbox.updateMany({where:claim,data:{deliveryState:"sent",deliveryToken:null,sentAt:now,providerId:result.id??null,lastError:null}});sent++;}
    else await db.emailOutbox.updateMany({where:claim,data:{deliveryState:"queued",deliveryToken:null,lastError:result.reason,nextAttemptAt:new Date(now.getTime()+Math.min(3600_000,60_000*2**Math.min(row.attempts,6)))}});
    // Deja margen al límite del proveedor y a los correos de servicio.
    if(Date.now()+600<deadline)await new Promise(resolve=>setTimeout(resolve,600));
  }
  return sent;
}

async function deliverOptional(row: EmailOutbox, recipient: NonNullable<Awaited<ReturnType<typeof optionalRecipient>>>, deadline: number): Promise<{sent:boolean;id?:string;reason?:string}> {
  const base=(process.env.APP_URL||"http://localhost:3000").replace(/\/$/,"");
  let token:string;try{token=unsubscribeToken(recipient.user.id);}catch{return{sent:false,reason:"unsubscribe-not-configured"};}
  const unsubscribe=`${base}/correos/baja?token=${encodeURIComponent(token)}`,oneClick=`${base}/api/comunicaciones/baja?token=${encodeURIComponent(token)}`;
  const content:EmailContent={purpose:"marketing",subject:emailBrandText(row.subject),text:emailBrandText(`${row.text}\n\n${base}${recipient.content.path}\n\nRecibís este correo porque elegiste consejos o novedades. Podés darte de baja: ${unsubscribe}`),action:{label:recipient.content.label,path:recipient.content.path},unsubscribeUrl:unsubscribe};
  try{
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:`Bearer ${process.env.RESEND_API_KEY}`,"content-type":"application/json","Idempotency-Key":row.dedupeKey},body:JSON.stringify({from:emailBrandText(process.env.EMAIL_FROM||"Somos Guafra <avisos@somosguafra.com>"),to:[row.to],subject:content.subject,text:content.text,html:renderEmail(content,base),headers:{"List-Unsubscribe":`<${oneClick}>`,"List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}}),signal:AbortSignal.timeout(Math.min(8000,Math.max(1,deadline-Date.now())))});
    if(!response.ok)return{sent:false,reason:`http-${response.status}`};
    const data=await response.json() as {id?:string};return typeof data.id === "string" && data.id.length > 0 && data.id.length <= 200 ? {sent:true,id:data.id} : {sent:false,reason:"provider-response-uncertain"};
  }catch{return{sent:false,reason:"network-or-delivery-uncertain"};}
}

export async function runOptionalEmailMaintenance(db: Db, now = new Date(), timeBudgetMs=10_000) {
  if(!process.env.RESEND_API_KEY || !optionalEmailHours(now))return{queued:0,sent:0,skipped:true};
  const key="optional-email-maintenance",token=randomUUID();
  const acquired=await db.$queryRaw<{key:string}[]>`INSERT INTO "JobLease" ("key","token","expiresAt") VALUES (${key},${token},${new Date(now.getTime()+180_000)}) ON CONFLICT ("key") DO UPDATE SET "token"=EXCLUDED."token","expiresAt"=EXCLUDED."expiresAt" WHERE "JobLease"."expiresAt"<=${now} RETURNING "key"`;
  if(!acquired.length)return{queued:0,sent:0,skipped:true};
  const deadline=Date.now()+timeBudgetMs;
  try{const queued=await queueOptionalEmails(db,now,deadline);return{queued,sent:Date.now()<deadline?await drainOptionalEmails(db,now,deadline-Date.now()):0,skipped:false};}
  finally{await db.jobLease.deleteMany({where:{key,token}});}
}
