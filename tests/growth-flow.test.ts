import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, recordMovement } from "@/server/ledger";
import { goalsOverview } from "@/server/planning";
import { growthReport } from "@/server/growth-report";
import { GROWTH_COOKIE, GROWTH_CONSENT, CAMPAIGN_PREFIX } from "@/lib/growth";

const context = vi.hoisted(()=>({ db: null as unknown, jar: new Map<string,string>() }));
vi.mock("@/lib/db",()=>({getDb:()=>context.db}));
vi.mock("next/headers",()=>({cookies:async()=>({get:(key:string)=>{const value=context.jar.get(key);return value?{value}:undefined;},delete:(key:string)=>context.jar.delete(key)})}));
import { attachAcquisition, readAttribution, signAttribution } from "@/server/growth";
import { GET, POST } from "@/app/api/crecimiento/route";

let t: Awaited<ReturnType<typeof startTestDb>>;
const originalOrigin=process.env.APP_URL, originalSecret=process.env.AUTH_SECRET;
beforeAll(async()=>{ process.env.APP_URL="http://localhost:3000"; process.env.AUTH_SECRET="local-growth-test-secret-not-production"; t=await startTestDb(); context.db=t.db;
  await t.db.appSetting.create({data:{key:`${CAMPAIGN_PREFIX}instagram-test`,value:{code:"instagram-test",name:"Prueba",source:"instagram",medium:"organic",path:"/",spend:10000}}});
},60000);
afterAll(async()=>{await t?.stop();if(originalOrigin===undefined)delete process.env.APP_URL;else process.env.APP_URL=originalOrigin;if(originalSecret===undefined)delete process.env.AUTH_SECRET;else process.env.AUTH_SECRET=originalSecret;});
function request(body: unknown, cookie?: string, origin="http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/crecimiento",{method:"POST",headers:{origin,"Content-Type":"application/json",...(cookie?{cookie}: {})},body:JSON.stringify(body)});
}
it("rechaza origen externo y entradas inválidas sin crear visitas",async()=>{
  expect((await POST(request({consent:true,campaign:"instagram-test"},undefined,"https://evil.test"))).status).toBe(403);
  expect((await POST(request({consent:"yes"}))).status).toBe(400);
  expect((await POST(request({consent:true,campaign:"unknown-code"}))).status).toBe(404);
  expect(await t.db.auditLog.count({where:{action:"growth.visit"}})).toBe(0);
});
it("rechazar elimina la atribución sin registrar visitas",async()=>{
  const response=await POST(request({consent:false}));
  expect(response.status).toBe(200);
  expect(response.cookies.get(GROWTH_CONSENT)?.value).toBe("no");
  expect(response.cookies.get(GROWTH_COOKIE)?.value).toBe("");
  expect(await t.db.auditLog.count({where:{action:"growth.visit"}})).toBe(0);
});
it("solo aceptar crea una visita y una cookie firmada; repetir no duplica",async()=>{
  const response=await POST(request({consent:true,campaign:"instagram-test"}));
  expect(response.status).toBe(200);
  const raw=response.cookies.get(GROWTH_COOKIE)!.value;
  expect(response.cookies.get(GROWTH_COOKIE)?.httpOnly).toBe(true);
  expect(readAttribution(raw)?.campaign).toBe("instagram-test");
  expect(readAttribution(raw+"x")).toBeNull();
  expect(readAttribution(raw,Date.now()+31*864e5)).toBeNull();
  expect((await POST(request({consent:true,campaign:"instagram-test"},`${GROWTH_COOKIE}=${raw}`))).status).toBe(200);
  expect(await t.db.auditLog.count({where:{action:"growth.visit"}})).toBe(1);
});
it("un registro sin consentimiento no se atribuye; con permiso se atribuye una sola vez",async()=>{
  const raw=signAttribution("instagram-test"), attribution=readAttribution(raw)!;
  const user=await t.db.user.create({data:{email:"growth@audit.invalid",name:"Demo",passwordHash:"fixture",createdAt:new Date("2026-11-01T12:00:00Z")}});
  const ws=await createWorkspaceForUser(t.db,user.id);
  await t.db.auditLog.create({data:{action:"growth.visit",entity:"instagram-test",entityId:attribution.visitor}});
  context.jar.set(GROWTH_COOKIE,raw);context.jar.set(GROWTH_CONSENT,"no");
  await attachAcquisition(user.id);
  expect(await t.db.auditLog.count({where:{action:"growth.signup"}})).toBe(0);
  context.jar.set(GROWTH_CONSENT,"yes");
  await Promise.all([attachAcquisition(user.id),attachAcquisition(user.id)]);
  expect(await t.db.auditLog.count({where:{action:"growth.signup",userId:user.id}})).toBe(1);
  const account=await createAccount(t.db,ws.id,{name:"Demo",type:"CASH",currency:"ARS",initialBalance:"0",initialDate:new Date("2026-11-01")});
  await recordMovement(t.db,ws.id,{kind:"INCOME",description:"Ficticio",amount:"100",accountId:account.id,status:"PAID",effectiveDate:new Date("2026-11-01")});
  await t.db.productActivity.create({data:{userId:user.id,day:new Date("2026-11-08T00:00:00Z")}});
  await t.db.invoice.create({data:{workspaceId:ws.id,provider:"mercadopago",providerRef:"synthetic-growth-rejected",amount:7499,currency:"ARS",status:"rejected"}});
  let row=(await growthReport(t.db,"2026-12-14")).find(r=>r.code==="instagram-test")!;
  expect(row.signups).toBe(1n);expect(row.activated).toBe(1n);expect(row.paid).toBe(0n);expect(row.returned7).toBe(1n);
  const invoice=await t.db.invoice.create({data:{workspaceId:ws.id,provider:"mercadopago",providerRef:"synthetic-growth-approved",amount:7499,currency:"ARS",status:"approved",paidAt:new Date()}});
  row=(await growthReport(t.db,"2026-12-14")).find(r=>r.code==="instagram-test")!;
  expect(row.paid).toBe(1n);
  await t.db.invoice.update({where:{id:invoice.id},data:{status:"refunded",refundedAmount:7499}});
  expect((await growthReport(t.db,"2026-12-14")).find(r=>r.code==="instagram-test")!.paid).toBe(0n);
  await t.db.workspace.update({where:{id:ws.id},data:{excludeFromMetrics:true}});
  expect((await growthReport(t.db,"2026-12-14")).find(r=>r.code==="instagram-test")!.signups).toBe(0n);
});

it("el resumen del servidor también limita fechas extremas y conserva centavos",async()=>{
  const user=await t.db.user.create({data:{email:"goal-horizon@audit.invalid",name:"Demo",passwordHash:"fixture"}});
  const ws=await createWorkspaceForUser(t.db,user.id);
  await t.db.goal.create({data:{workspaceId:ws.id,name:"Meta enorme",targetAmount:"1922222",monthlyContribution:"100.25",currency:"ARS"}});
  const goal=(await goalsOverview(t.db,ws.id,new Date("2026-12-14")))[0];
  expect(goal.eta).toBeNull();expect(goal.planned?.toString()).toBe("100.25");
});

it("valida el origen público configurado y no un host interno de despliegue",async()=>{
  const previous=process.env.APP_URL;process.env.APP_URL="http://127.0.0.1:3154";
  try {
    const request=new NextRequest("http://localhost:3154/api/crecimiento",{method:"POST",headers:{origin:"http://127.0.0.1:3154","Content-Type":"application/json"},body:JSON.stringify({consent:false})});
    expect((await POST(request)).status).toBe(200);
  } finally {if(previous===undefined)delete process.env.APP_URL;else process.env.APP_URL=previous;}
});

it("consultar si una campaña existe no crea visitas ni cookies",async()=>{
  const before=await t.db.auditLog.count({where:{action:"growth.visit"}});
  const response=await GET(new NextRequest("http://localhost:3000/api/crecimiento?campana=instagram-test"));
  expect(response.status).toBe(204);expect(response.cookies.getAll()).toHaveLength(0);
  expect(await t.db.auditLog.count({where:{action:"growth.visit"}})).toBe(before);
});
