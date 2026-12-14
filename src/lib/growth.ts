import { z } from "zod";

export const GROWTH_COOKIE = "somosguafra_attribution";
export const GROWTH_CONSENT = "somosguafra_measurement";
export const CAMPAIGN_PREFIX = "growth.campaign.";
export const campaignSchema = z.object({
  code: z.string().regex(/^[a-z0-9][a-z0-9-]{2,47}$/, "Usá de 3 a 48 letras minúsculas, números o guiones."),
  name: z.string().trim().min(3).max(80),
  source: z.enum(["instagram", "google", "referidos", "otros"]),
  medium: z.enum(["organic", "paid", "referral"]),
  path: z.enum(["/", "/herramientas", "/herramientas/cuotas", "/herramientas/presupuesto-50-30-20", "/herramientas/fondo-de-emergencia", "/productores", "/guias"]),
  spend: z.coerce.number().finite().min(0).max(1000000000),
});
export type Campaign = z.infer<typeof campaignSchema>;
export function campaignUrl(origin: string, campaign: Campaign) {
  const url = new URL(campaign.path, origin);
  url.searchParams.set("utm_source", campaign.source);
  url.searchParams.set("utm_medium", campaign.medium);
  url.searchParams.set("utm_campaign", campaign.code);
  return url.toString();
}
export function acquisitionCost(spend: number, people: number) { return people > 0 ? spend / people : null; }
