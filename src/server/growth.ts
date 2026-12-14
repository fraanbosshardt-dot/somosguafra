import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { requireAuthSecret } from "@/lib/auth/secret";
import { getDb } from "@/lib/db";
import { CAMPAIGN_PREFIX, campaignSchema, GROWTH_COOKIE, GROWTH_CONSENT } from "@/lib/growth";
import { reportError } from "@/lib/diagnostics";

const signature = (body: string) => createHmac("sha256", requireAuthSecret()).update(`growth-v1:${body}`).digest("base64url");
export function signAttribution(campaign: string, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ campaign, visitor: randomUUID(), expires: now + 30 * 864e5 })).toString("base64url");
  return `${body}.${signature(body)}`;
}
export function readAttribution(raw: string | undefined, now = Date.now()): { campaign: string; visitor: string; expires: number } | null {
  if (!raw || raw.length > 1024) return null;
  try {
    const [body, sig, extra] = raw.split(".");
    if (!body || !sig || extra) return null;
    const a = Buffer.from(signature(body)), b = Buffer.from(sig);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const value = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof value.campaign === "string" && /^[a-z0-9][a-z0-9-]{2,47}$/.test(value.campaign) && typeof value.visitor === "string" && /^[a-f0-9-]{36}$/.test(value.visitor) && Number.isFinite(value.expires) && value.expires > now && value.expires <= now + 30 * 864e5 ? value : null;
  } catch { return null; }
}
export async function growthCampaigns() {
  const rows = await getDb().appSetting.findMany({ where: { key: { startsWith: CAMPAIGN_PREFIX } }, orderBy: { key: "asc" }, take: 100 });
  return rows.flatMap(row => { const value = campaignSchema.safeParse(row.value); return value.success ? [value.data] : []; });
}
// Nunca bloquea un registro. Solo atribuye cuentas nuevas con consentimiento explícito.
export async function attachAcquisition(userId: string) {
  try {
    const jar = await cookies();
    const attribution = jar.get(GROWTH_CONSENT)?.value === "yes" ? readAttribution(jar.get(GROWTH_COOKIE)?.value) : null;
    if (!attribution) return;
    const db = getDb();
    await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`growth-signup:${userId}`}))`;
      if (await tx.auditLog.findFirst({ where: { action: "growth.signup", userId } })) return;
      // El token debe proceder de una visita aceptada, no solo de una cookie firmada.
      if (!await tx.auditLog.findFirst({ where: { action: "growth.visit", entityId: attribution.visitor, entity: attribution.campaign } })) return;
      await tx.auditLog.create({ data: { action: "growth.signup", userId, entity: attribution.campaign, entityId: attribution.visitor, meta: { consent: "growth-v1" } } });
    });
    jar.delete(GROWTH_COOKIE);
  } catch (error) { reportError("growth-signup", error); }
}
