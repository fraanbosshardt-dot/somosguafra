import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { FEATURE_COOKIE } from "@/lib/feature-intent";
const state = vi.hoisted(()=>({ jar:new Map<string,string>(),session:null as null|{twoFactorVerified:boolean;user:{totpEnabledAt:Date|null;activeWorkspaceId:string|null;memberships:{workspaceId:string;workspace:{onboardedAt:Date|null}}[]}} }));
vi.mock("server-only",()=>({}));
vi.mock("next/headers",()=>({cookies:async()=>({get:(key:string)=>{const value=state.jar.get(key);return value?{value}:undefined;},delete:(key:string)=>state.jar.delete(key)}),headers:async()=>new Headers()}));
vi.mock("@/lib/db",()=>({getDb:()=>({})}));
vi.mock("@/lib/auth/session",async original=>({...await original<typeof import("@/lib/auth/session")>(),getSession:async()=>state.session}));
import { GET } from "@/app/empezar/route";
import { landingPath } from "@/lib/auth/session";
beforeEach(()=>{state.jar.clear();state.session=null;});
it("solo recuerda una función permitida y lleva al registro sin sesión",async()=>{
  const r=await GET(new NextRequest("http://localhost:3000/empezar?funcion=presupuesto"));
  expect(new URL(r.headers.get("location")!).pathname).toBe("/registro");
  expect(r.cookies.get(FEATURE_COOKIE)?.value).toBe("presupuesto");
  expect(r.cookies.get(FEATURE_COOKIE)?.httpOnly).toBe(true);
  expect(r.headers.get("cache-control")).toContain("no-store");
  const bad=await GET(new NextRequest("http://localhost:3000/empezar?funcion=https://evil.test"));
  expect(new URL(bad.headers.get("location")!).pathname).toBe("/herramientas");
});
it("la bienvenida conserva la intención y al terminar delega su consumo al controlador",async()=>{
  state.jar.set(FEATURE_COOKIE,"objetivos");
  expect(await landingPath("/bienvenida")).toBe("/bienvenida");
  expect(state.jar.has(FEATURE_COOKIE)).toBe(true);
  expect(await landingPath("/app")).toBe("/empezar?funcion=objetivos");
  expect(state.jar.has(FEATURE_COOKIE)).toBe(true);
});
it("una cuenta existente sin bienvenida terminada conserva la función",async()=>{
  state.session={twoFactorVerified:true,user:{totpEnabledAt:null,activeWorkspaceId:null,memberships:[{workspaceId:"demo",workspace:{onboardedAt:null}}]}};
  const response=await GET(new NextRequest("http://localhost:3000/empezar?funcion=objetivos"));
  expect(new URL(response.headers.get("location")!).pathname).toBe("/bienvenida");
  expect(response.cookies.get(FEATURE_COOKIE)?.value).toBe("objetivos");
});
it("invitaciones y contratación conservan su prioridad",async()=>{
  state.jar.set(FEATURE_COOKIE,"objetivos");state.jar.set("somosguafra_after","/suscribirme?ciclo=anual");
  expect(await landingPath("/app")).toBe("/suscribirme?ciclo=anual");
  expect(state.jar.has(FEATURE_COOKIE)).toBe(true);
  state.jar.set("somosguafra_invite","a".repeat(24));
  expect(await landingPath("/app")).toBe(`/invitacion/${"a".repeat(24)}`);
});
it("una sesión lista entra directo y una incompleta debe verificar segundo factor",async()=>{
  state.session={twoFactorVerified:true,user:{totpEnabledAt:null,activeWorkspaceId:null,memberships:[{workspaceId:"demo",workspace:{onboardedAt:new Date()}}]}};
  const ready=await GET(new NextRequest("http://localhost:3000/empezar?funcion=deudas"));
  expect(new URL(ready.headers.get("location")!).pathname).toBe("/app/deudas");
  state.session.twoFactorVerified=false;state.session.user.totpEnabledAt=new Date();
  const pending=await GET(new NextRequest("http://localhost:3000/empezar?funcion=deudas"));
  expect(new URL(pending.headers.get("location")!).pathname).toBe("/verificar");
  expect(pending.cookies.get(FEATURE_COOKIE)?.value).toBe("deudas");
});
