"use server";
import { requireAdmin, adminAudit } from "@/lib/auth/admin";
import { getDb } from "@/lib/db";
import { CAMPAIGN_PREFIX, campaignSchema } from "@/lib/growth";
import { parseAmount } from "@/lib/money";
import { revalidatePath } from "next/cache";
import type { FormState } from "./auth";

export async function createCampaignAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin("owner");
  const parsed = campaignSchema.safeParse({ ...Object.fromEntries(fd), spend: 0 });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const db = getDb(), campaign = parsed.data;
  const outcome = await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'growth-campaigns'}))`;
    const key = `${CAMPAIGN_PREFIX}${campaign.code}`;
    if (await tx.appSetting.findUnique({ where: { key } })) return "Ese código ya existe. Usá el enlace de la campaña existente.";
    if (await tx.appSetting.count({ where: { key: { startsWith: CAMPAIGN_PREFIX } } }) >= 100) return "Se alcanzó el límite de 100 campañas.";
    await tx.appSetting.create({ data: { key, value: campaign } });
    return null;
  });
  if (outcome) return { error: outcome };
  await adminAudit(admin, "growth.campaign_created", { entityId: campaign.code });
  revalidatePath("/admin/crecimiento");
  return { ok: "Campaña creada. Ya podés copiar su enlace. No se enviaron mensajes ni se publicaron anuncios." };
}

export async function campaignSpendAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin("owner");
  const code = String(fd.get("code") ?? ""), amount = parseAmount(String(fd.get("spend") ?? ""));
  if (!/^[a-z0-9][a-z0-9-]{2,47}$/.test(code) || !amount || amount.isNegative() || amount.gt(1000000000) || amount.decimalPlaces() > 2) return { error: "Revisá la inversión acumulada en ARS, con hasta dos decimales." };
  const db = getDb();
  const stored = await db.appSetting.findUnique({ where: { key: `${CAMPAIGN_PREFIX}${code}` } });
  const parsed = campaignSchema.safeParse(stored?.value);
  if (!parsed.success) return { error: "No encontramos esa campaña." };
  await db.appSetting.update({ where: { key: `${CAMPAIGN_PREFIX}${code}` }, data: { value: { ...parsed.data, spend: amount.toNumber() } } });
  await adminAudit(admin, "growth.spend_updated", { entityId: code, meta: { currency: "ARS", amount: amount.toString() } });
  revalidatePath("/admin/crecimiento");
  return { ok: "Inversión acumulada actualizada. Es un registro comercial; no crea un gasto en Finanzas." };
}
