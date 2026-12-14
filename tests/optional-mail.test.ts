import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only",()=>({}));
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, recordMovement } from "@/server/ledger";
import { saveCommunicationPreferences, unsubscribeOptionalEmail } from "@/server/communication-preferences";
import { COMMUNICATION_CONSENT_VERSION } from "@/lib/communication-preferences";
import { OPTIONAL_EMAIL_SETTINGS, optionalEmailHours } from "@/lib/optional-email";
import { drainOptionalEmails, queueOptionalEmails, prepareNewsEmail, runOptionalEmailMaintenance } from "@/server/optional-mail";
import { operationsSnapshot } from "@/server/operations";
import { drainEmailOutbox } from "@/server/billing-mail";

let t:Awaited<ReturnType<typeof startTestDb>>,sequence=0;
const now=new Date("2026-12-14T15:00:00Z"),day=864e5;
const send=vi.fn();
beforeAll(async()=>{t=await startTestDb();},60000);
afterAll(async()=>{await t?.stop();});
beforeEach(async()=>{
  await t.sql.exec('TRUNCATE "User","Workspace","EmailOutbox","EmailCampaign","ProductNews","AppSetting","JobLease" CASCADE');
  vi.stubEnv("RESEND_API_KEY","synthetic-only-key");vi.stubEnv("AUTH_SECRET","synthetic-optional-mail-secret-more-than-32-characters");vi.stubEnv("APP_URL","https://somosguafra.com");
  send.mockReset().mockImplementation(async()=>new Response(JSON.stringify({id:`synthetic-${++sequence}`})));
  vi.stubGlobal("fetch",send);
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
async function person(kind:"setup"|"first-use"="setup", options:{consent?:boolean;verified?:boolean;internal?:boolean;oldVersion?:boolean;tips?:boolean;news?:boolean}={}){
  const user=await t.db.user.create({data:{email:`optional-${++sequence}@audit.invalid`,name:"Persona ficticia",passwordHash:"fixture",createdAt:new Date(now.getTime()-5*day),emailVerified:options.verified===false?null:now}});
  const ws=await createWorkspaceForUser(t.db,user.id);
  await t.db.workspace.update({where:{id:ws.id},data:{excludeFromMetrics:options.internal??false,onboardedAt:kind==="first-use"?new Date(now.getTime()-3*day):null}});
  if(options.consent!==false)await t.db.communicationPreference.create({data:{userId:user.id,tips:options.tips??true,news:options.news??true,offers:false,consentVersion:options.oldVersion?"2026-11-24":COMMUNICATION_CONSENT_VERSION,updatedAt:new Date(now.getTime()-3600_000)}});
  return{user,ws};
}
async function news(at=now){return t.db.productNews.create({data:{title:"Una mejora útil",body:"Conocé la guía de presupuestos. Sin información personal.",publishedAt:at}});}

it("solo encola con consentimiento nuevo, correo verificado y espacio no interno",async()=>{
  const valid=await person();await person("setup",{consent:false});await person("setup",{verified:false});await person("setup",{internal:true});await person("setup",{oldVersion:true});
  expect(await queueOptionalEmails(t.db,now)).toBe(1);
  expect(await drainOptionalEmails(t.db,now)).toBe(1);
  expect(send).toHaveBeenCalledOnce();
  const request=send.mock.calls[0][1],payload=JSON.parse(request.body);
  expect(payload.to).toEqual([valid.user.email]);expect(payload.headers).toMatchObject({"List-Unsubscribe-Post":"List-Unsubscribe=One-Click"});
  expect(payload.headers["List-Unsubscribe"]).toContain("/api/comunicaciones/baja?token=");
  expect(payload.html).toContain("Dar de baja los correos opcionales");expect(payload.html).not.toContain("Un correo de servicio para acompañar");
  expect(request.headers["Idempotency-Key"]).toBe(`marketing/${valid.user.id}/setup`);
});
it("suprime consejos que quedaron obsoletos y no lee datos financieros para redactarlos",async()=>{
  const setup=await person(),first=await person("first-use");
  expect(await queueOptionalEmails(t.db,now)).toBe(2);
  await t.db.workspace.update({where:{id:setup.ws.id},data:{onboardedAt:now}});
  const account=await createAccount(t.db,first.ws.id,{name:"No debe aparecer",currency:"ARS",type:"CASH",initialBalance:0,initialDate:now});
  await recordMovement(t.db,first.ws.id,{kind:"EXPENSE",accountId:account.id,amount:12345,description:"Dato privado que no se envía",status:"PAID",effectiveDate:now});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
  expect(await t.db.emailOutbox.count({where:{deliveryState:"suppressed"}})).toBe(2);
});
it("la baja detiene pendientes y conserva correos de servicio",async()=>{
  const {user}=await person();await queueOptionalEmails(t.db,now);
  await t.db.emailOutbox.create({data:{dedupeKey:"billing/test",to:user.email,purpose:"billing",subject:"Servicio",text:"Servicio"}});
  await unsubscribeOptionalEmail(t.db,user.id);
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
  expect((await t.db.emailOutbox.findUniqueOrThrow({where:{dedupeKey:"billing/test"}})).deliveryState).toBe("queued");
});
it("el remitente transaccional nunca procesa la cola opcional",async()=>{
  await person();await queueOptionalEmails(t.db,now);
  expect(await drainEmailOutbox(t.db)).toBe(0);expect(send).not.toHaveBeenCalled();
  expect(await t.db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"queued"}})).toBe(1);
});
it("ejecuciones simultáneas y repetidas no duplican una ayuda",async()=>{
  await person();
  await Promise.all([runOptionalEmailMaintenance(t.db,now),runOptionalEmailMaintenance(t.db,now)]);
  await runOptionalEmailMaintenance(t.db,now);
  expect(send).toHaveBeenCalledOnce();expect(await t.db.emailOutbox.count({where:{purpose:"marketing"}})).toBe(1);
});
it("requiere programar la novedad expresamente y respeta un opcional por semana",async()=>{
  const {user}=await person();await runOptionalEmailMaintenance(t.db,now);
  const at=new Date(now.getTime()+day),item=await news(at);
  expect(await queueOptionalEmails(t.db,at)).toBe(0);
  await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",at);await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",at);
  expect(await t.db.emailCampaign.count()).toBe(1);
  expect(await queueOptionalEmails(t.db,at)).toBe(0);
  const weekLater=new Date(now.getTime()+7*day+60_000);
  expect(await queueOptionalEmails(t.db,weekLater)).toBe(1);expect(await drainOptionalEmails(t.db,weekLater)).toBe(1);
  expect(send).toHaveBeenCalledTimes(2);
  expect((await t.db.emailOutbox.findUniqueOrThrow({where:{dedupeKey:`marketing/${user.id}/news/${item.id}`}})).deliveryState).toBe("sent");
});
it("no manda novedades históricas ni a permisos otorgados después de programar",async()=>{
  const {user}=await person("setup",{tips:false});const item=await news();await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",now);
  await t.db.communicationPreference.update({where:{userId:user.id},data:{updatedAt:new Date(now.getTime()+1)}});
  expect(await queueOptionalEmails(t.db,now)).toBe(0);
  const old=await news(new Date(now.getTime()-8*day));expect(await prepareNewsEmail(t.db,old.id,"owner@audit.invalid",now)).toBe(false);
});
it("no envía una novedad que se eliminó después de programarla",async()=>{
  await person("setup",{tips:false});const item=await news();await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",now);
  expect(await queueOptionalEmails(t.db,now)).toBe(1);
  await t.db.productNews.delete({where:{id:item.id}});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
});
it("reintenta con la misma identidad y no reenvía si la entrega queda incierta",async()=>{
  await person();await queueOptionalEmails(t.db,now);
  send.mockResolvedValueOnce(new Response("{}",{status:429}));
  expect(await drainOptionalEmails(t.db,now)).toBe(0);
  expect(await drainOptionalEmails(t.db,new Date(now.getTime()+120000))).toBe(1);
  expect(send.mock.calls[0][1].headers["Idempotency-Key"]).toBe(send.mock.calls[1][1].headers["Idempotency-Key"]);
  expect(send.mock.calls[0][1].body).toBe(send.mock.calls[1][1].body);
});
it("cuarentena de una entrega incierta después de la ventana del proveedor",async()=>{
  await person();await queueOptionalEmails(t.db,now);
  await t.db.emailOutbox.updateMany({where:{purpose:"marketing"},data:{firstAttemptAt:new Date(now.getTime()-21*3600_000),attempts:1}});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
  expect(await t.db.emailOutbox.count({where:{deliveryState:"uncertain"}})).toBe(1);
});
it("permite pausar sin tocar avisos de servicio ni preferencias",async()=>{
  const {user}=await person();await queueOptionalEmails(t.db,now);
  await t.db.appSetting.create({data:{key:OPTIONAL_EMAIL_SETTINGS,value:{enabled:false,tips:true,news:true}}});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);
  expect((await t.db.communicationPreference.findUniqueOrThrow({where:{userId:user.id}})).tips).toBe(true);
});
it("limita diez opcionales diarios entre todas las campañas",async()=>{
  for(let i=0;i<12;i++)await person();
  expect(await queueOptionalEmails(t.db,now)).toBe(12);
  expect(await drainOptionalEmails(t.db,now,20000)).toBe(10);
  expect(await drainOptionalEmails(t.db,now,20000)).toBe(0);expect(send).toHaveBeenCalledTimes(10);
});
it("no envía fuera del horario de Argentina",async()=>{
  expect(optionalEmailHours(new Date("2026-12-14T12:00:00Z"))).toBe(true);
  for(const date of ["2026-12-13T15:00:00Z","2026-12-14T11:59:00Z","2026-12-14T20:00:00Z"]){
    expect(optionalEmailHours(new Date(date))).toBe(false);
    expect((await runOptionalEmailMaintenance(t.db,new Date(date))).skipped).toBe(true);
  }
  expect(send).not.toHaveBeenCalled();
});
it("si retira el permiso después de encolar, el envío lo vuelve a comprobar",async()=>{
  const {user}=await person();await queueOptionalEmails(t.db,now);
  await saveCommunicationPreferences(t.db,user.id,{tips:false,news:false,offers:false});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
});
it("no envía al correo anterior si cambia el destinatario",async()=>{
  const {user}=await person();await queueOptionalEmails(t.db,now);
  await t.db.user.update({where:{id:user.id},data:{email:"changed@audit.invalid"}});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
});
it("personas en enfriamiento no bloquean el avance del lote",async()=>{
  const eligible=await person();
  const users=Array.from({length:40},(_,i)=>({id:`cooling-${i}`,email:`cooling-${i}@audit.invalid`,name:"Demo",passwordHash:"fixture",createdAt:new Date(now.getTime()-5*day),emailVerified:now}));
  await t.db.user.createMany({data:users});
  await t.db.membership.createMany({data:users.map(u=>({userId:u.id,workspaceId:eligible.ws.id,role:"OWNER"}))});
  await t.db.communicationPreference.createMany({data:users.map(u=>({userId:u.id,tips:true,news:false,offers:false,consentVersion:COMMUNICATION_CONSENT_VERSION,updatedAt:new Date(now.getTime()-2*day)}))});
  await t.db.emailOutbox.createMany({data:users.map(u=>({dedupeKey:`marketing/${u.id}/first-use`,purpose:"marketing",to:u.email,subject:"Demo",text:"Demo",deliveryState:"sent",sentAt:new Date(now.getTime()-day)}))});
  expect(await queueOptionalEmails(t.db,now)).toBe(1);
  expect(await t.db.emailOutbox.findUnique({where:{dedupeKey:`marketing/${eligible.user.id}/setup`}})).not.toBeNull();
});

it("los opcionales demorados no disparan una falsa alarma de correo transaccional",async()=>{
  vi.stubEnv("MP_ACCESS_TOKEN","");
  const old=new Date(now.getTime()-6*3600_000);
  await t.db.emailOutbox.createMany({data:[{dedupeKey:"marketing/old/setup",purpose:"marketing",to:"optional@audit.invalid",subject:"Demo",text:"Demo",createdAt:old},{dedupeKey:"marketing/unknown/setup",purpose:"marketing",to:"uncertain@audit.invalid",subject:"Demo",text:"Demo",createdAt:old,deliveryState:"uncertain"}]});
  const healthy=await operationsSnapshot(t.db,now);expect(healthy.emailAgeMinutes).toBe(0);expect(healthy.uncertainEmails).toBe(0);expect(healthy.ok).toBe(true);
  await t.db.emailOutbox.create({data:{dedupeKey:"billing/old",purpose:"billing",to:"service@audit.invalid",subject:"Servicio",text:"Servicio",createdAt:old}});
  const critical=await operationsSnapshot(t.db,now);expect(critical.ok).toBe(false);expect(critical.emailAgeMinutes).toBe(360);
});
it("guardar otra categoría no cancela una novedad que sigue consentida",async()=>{
  const {user}=await person("setup",{tips:false});const item=await news();await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",now);
  expect(await queueOptionalEmails(t.db,now)).toBe(1);
  await saveCommunicationPreferences(t.db,user.id,{tips:true,news:true,offers:false});
  expect(await t.db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"queued"}})).toBe(1);
  expect(await drainOptionalEmails(t.db,now)).toBe(1);expect(send).toHaveBeenCalledOnce();
});
it("retirar una categoría conserva la otra y no reactiva una novedad cancelada",async()=>{
  const {user}=await person("setup",{tips:false});const item=await news();await prepareNewsEmail(t.db,item.id,"owner@audit.invalid",now);await queueOptionalEmails(t.db,now);
  await saveCommunicationPreferences(t.db,user.id,{tips:true,news:false,offers:false});
  expect(await t.db.emailOutbox.count({where:{purpose:"marketing",deliveryState:"suppressed"}})).toBe(1);
  await saveCommunicationPreferences(t.db,user.id,{tips:true,news:true,offers:false});
  expect(await drainOptionalEmails(t.db,now)).toBe(0);expect(send).not.toHaveBeenCalled();
});
