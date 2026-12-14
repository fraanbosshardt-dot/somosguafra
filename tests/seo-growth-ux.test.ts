import { describe, expect, it } from "vitest";
import { goalHorizon } from "@/lib/goal-horizon";
import { installmentAdvice } from "@/lib/installment-advice";
import { featureIntent } from "@/lib/feature-intent";
import { acquisitionCost, campaignSchema, campaignUrl } from "@/lib/growth";
import { pageMetadata } from "@/lib/seo";
import { GUIDES, relatedGuides } from "@/content/guides";
import sitemap from "@/app/sitemap";

describe("Objetivos y consejo de cuotas", () => {
  it("conserva centavos en el cálculo y no adelanta un mes por errores de coma flotante", () => {
    expect(goalHorizon(100.25,100.25,"2026-12-14")).toBe("llegás en enero 2027");
    expect(goalHorizon(0.3,0.1,"2026-12-14")).toBe("llegás en marzo 2027");
  });
  it("trata aportes cero, metas alcanzadas y horizontes extremos", () => {
    expect(goalHorizon(100,0,"2026-12-14")).toContain("elegí un aporte");
    expect(goalHorizon(0,100,"2026-12-14")).toBe("ya alcanzaste la meta");
    expect(goalHorizon(1922222,1,"2026-12-14")).toContain("supera los 50 años");
    expect(goalHorizon(1e18,0.01,"2026-12-14")).not.toMatch(/NaN|undefined/);
  });
  it("no recomienda cuotas para solucionar un déficit de gastos fijos", () => {
    expect(installmentAdvice(300000,500000)).not.toContain("más cuotas");
    expect(installmentAdvice(500000,500000)).not.toContain("más cuotas");
    expect(installmentAdvice(800000,500000)).toContain("si no aumenta el costo total");
  });
});
describe("Continuidad y metadatos", () => {
  it("solo acepta funciones predefinidas, nunca un destino arbitrario", () => {
    expect(featureIntent("presupuesto")?.path).toBe("/app/presupuestos");
    for (const invalid of ["https://evil.test", "//evil.test", "/admin", "__proto__", null, "constructor"]) expect(featureIntent(invalid)).toBeNull();
  });
  it("las vistas previas usan el título y la URL propios", () => {
    const meta = pageMetadata({ title:"Cuotas", description:"Comparar", alternates:{ canonical:"/herramientas/cuotas" } });
    expect(meta.openGraph).toMatchObject({ title:"Cuotas",description:"Comparar",url:"/herramientas/cuotas" });
    expect(meta.twitter).toMatchObject({ title:"Cuotas",description:"Comparar" });
  });
  it("conserva los metadatos específicos de artículos", () => {
    expect(pageMetadata({ title:"Guía",openGraph:{type:"article",title:"Guía",url:"/guias/test"} }).openGraph).toMatchObject({type:"article",url:"/guias/test"});
  });
  it("relaciona artículos existentes sin incluir el artículo actual ni duplicar", () => {
    for (const guide of GUIDES) {
      const related = relatedGuides(guide.slug);
      expect(related).toHaveLength(3);
      expect(new Set(related.map(g=>g.slug)).size).toBe(3);
      expect(related.some(g=>g.slug===guide.slug)).toBe(false);
    }
  });
  it("solo publica fechas editoriales conocidas, sin fechar todo como modificado hoy", () => {
    for (const entry of sitemap()) {
      const guide = GUIDES.find(g=>entry.url.endsWith(`/guias/${g.slug}`));
      expect(entry.lastModified).toBe(guide ? `${guide.updated ?? guide.date}T00:00:00Z` : undefined);
    }
  });
});
describe("Campañas", () => {
  const campaign = {code:"instagram-dic",name:"Diciembre",source:"instagram",medium:"organic",path:"/herramientas",spend:0};
  it("limita destinos y evita códigos con datos personales", () => {
    expect(campaignSchema.safeParse(campaign).success).toBe(true);
    expect(campaignSchema.safeParse({...campaign,code:"persona@gmail.com"}).success).toBe(false);
    expect(campaignSchema.safeParse({...campaign,path:"https://evil.test"}).success).toBe(false);
    expect(campaignSchema.safeParse({...campaign,spend:-1}).success).toBe(false);
  });
  it("construye enlaces sin importes ni otros datos", () => {
    const url = new URL(campaignUrl("https://somosguafra.com",campaignSchema.parse(campaign)));
    expect(url.pathname).toBe("/herramientas");
    expect([...url.searchParams.keys()]).toEqual(["utm_source","utm_medium","utm_campaign"]);
  });
  it("no confunde ausencia de conversiones con costo cero", () => {
    expect(acquisitionCost(10000,0)).toBeNull();
    expect(acquisitionCost(10000,4)).toBe(2500);
    expect(acquisitionCost(0,4)).toBe(0);
  });
});
