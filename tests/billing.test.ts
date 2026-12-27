import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { applyNotification, cancelSubscription, startCheckout, resumeCheckout, discardPendingCheckout, setManualPlan } from "@/server/billing";
import { publicPlan } from "@/server/public-plan";
import { effectivePlan, paidUntil, savePlanSettings, startFreeTrial, PRICES_DEFAULT } from "@/server/plans";
import { deleteAccount } from "@/server/admin-accounts";

let t: Awaited<ReturnType<typeof startTestDb>>, ws: string, userId: string;
const agreements = new Map<string, Record<string, any>>(), payments = new Map<string, Record<string, any>>();
const calls: { method: string; path: string; body?: any }[] = [];
let failCancel = "", sequence = 0;
const DAY = 864e5;
let authorizeDuringReplacement = false;
const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
  const path = url.replace("https://api.mercadopago.com", ""), method = init.method ?? "GET";
  const body = init.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, method, body });
  if (path === "/preapproval" && method === "POST") {
    const id = `checkout-${++sequence}`;
    const p = { ...body, id, init_point: `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=${id}` };
    agreements.set(id, p); return Response.json(p);
  }
  if (path.startsWith("/preapproval/")) {
    const id = path.split("/")[2], p = agreements.get(id);
    if (!p) return new Response("missing", { status: 404 });
    if (method === "PUT") { if (failCancel === id) return new Response("fail", { status: 503 }); Object.assign(p, body); }
    return Response.json(p);
  }
  if (path.startsWith("/authorized_payments/search")) {
    const q = new URL(url).searchParams;
    if (authorizeDuringReplacement && q.has("preapproval_id")) { agreements.get(q.get("preapproval_id")!)!.status = "authorized"; authorizeDuringReplacement = false; }
    return Response.json({ results: [...payments.values()].filter(p => q.has("payment_id") ? String(p.payment?.id) === q.get("payment_id") : p.preapproval_id === q.get("preapproval_id")) });
  }
  if (path.startsWith("/authorized_payments/")) return Response.json(payments.get(path.split("/")[2]) ?? {});
  if (path.startsWith("/v1/payments/")) {
    const p = [...payments.values()].find(p => String(p.payment?.id) === path.split("/")[3]);
    return Response.json({ id: p?.payment?.id, status: p?.payment?.status, transaction_amount: Number(p?.transaction_amount), transaction_amount_refunded: p?.refunded ?? 0, currency_id: "ARS", date_approved: p?.debit_date, date_last_updated: p?.paymentUpdated });
  }
  throw new Error(`Unexpected request: ${url}`);
});

beforeAll(async () => {
  t = await startTestDb();
  await savePlanSettings(t.db, { freeAlso: [], prices: PRICES_DEFAULT, pricesArs: { monthly: 7499, yearly: 74990 } });
  vi.stubEnv("MP_ACCESS_TOKEN", "LOCAL-TEST"); vi.stubEnv("MP_WEBHOOK_SECRET", "LOCAL-SECRET"); vi.stubEnv("RESEND_API_KEY", "");
  vi.stubGlobal("fetch", fetchMock);
});
beforeEach(async () => {
  const user = await t.db.user.create({ data: { email: `billing-${++sequence}@test.com`, name: "Test", passwordHash: "" } });
  userId = user.id; ws = (await createWorkspaceForUser(t.db, user.id)).id;
  calls.length = 0; failCancel = ""; authorizeDuringReplacement = false;
});
afterAll(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await t.stop(); });

async function checkout(cycle: "monthly" | "yearly" = "monthly", start?: Date) {
  const url = await startCheckout(t.db, ws, "test@test.com", cycle, "https://somosguafra.com/app", undefined, start);
  return new URL(url).searchParams.get("preapproval_id")!;
}
async function authorize(id: string) {
  agreements.get(id)!.status = "authorized";
  await applyNotification(t.db, "subscription_preapproval", id);
}
async function pay(id: string, agreement: string, status = "approved", start = new Date()) {
  const a = agreements.get(agreement)!;
  payments.set(id, { id, preapproval_id: agreement, transaction_amount: a.auto_recurring.transaction_amount, currency_id: "ARS", debit_date: start.toISOString(), date_created: new Date(start.getTime() - DAY).toISOString(), payment: { id: `real-${id}`, status } });
  await applyNotification(t.db, "subscription_authorized_payment", id);
}
const sub = () => t.db.subscription.findUniqueOrThrow({ where: { workspaceId: ws } });

it.each(["pending", "in_process", "authorized", "in_mediation", "approved"])("un pago %s ligado a la solicitud impide descartarla, reemplazarla o abrir otra vez el checkout", async status => {
  const id = await checkout(), pending = await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } });
  const before = await sub();
  await t.db.invoice.create({ data: { workspaceId: ws, provider: "fixture", providerRef: `guard-${id}`, agreementRef: id, status, amount: "7499", currency: "ARS" } });
  calls.length = 0;
  await expect(discardPendingCheckout(t.db, ws)).rejects.toThrow(/pago|confirmación/);
  await expect(resumeCheckout(t.db, ws)).rejects.toThrow(/pago|confirmación/);
  await expect(startCheckout(t.db, ws, "test@test.com", "yearly", "https://example.invalid/return", undefined, undefined, pending.id)).rejects.toThrow(/pago|confirmación/);
  expect(calls.some(c => c.method === "POST" || c.method === "PUT")).toBe(false);
  expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { id: pending.id } })).cancelRequestedAt).toBeNull();
  expect(await sub()).toEqual(before);
});

describe("ciclo completo de suscripción", () => {
  it("una autorización ocurrida durante la comprobación final impide cancelar y reemplazar el contrato", async () => {
    const id = await checkout(); const pending = await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } });
    authorizeDuringReplacement = true;
    await expect(startCheckout(t.db, ws, "test@test.com", "yearly", "https://somosguafra.com/app", undefined, undefined, pending.id)).rejects.toThrow("ya fue autorizada");
    expect(agreements.get(id)!.status).toBe("authorized");
    expect(calls.some(c => c.method === "PUT" && c.body?.status === "cancelled")).toBe(false);
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("un cambio de precio posterior al resumen exige revisar otra vez antes de crear un contrato", async () => {
    await expect(startCheckout(t.db, ws, "test@test.com", "monthly", "https://somosguafra.com/app", undefined, undefined, undefined, 7000)).rejects.toThrow("El precio cambió");
    expect(calls.filter(c => c.method === "POST")).toHaveLength(0);
    expect(await t.db.billingAgreement.count({ where: { workspaceId: ws } })).toBe(0);
  });
  it("un intento rechazado no crea un ingreso aunque venga una fecha en el resumen", async () => {
    const id = await checkout(); await authorize(id); await pay("rejected-no-revenue", id, "rejected");
    const invoice = await t.db.invoice.findUniqueOrThrow({ where: { providerRef: "rejected-no-revenue" } });
    expect(invoice.paidAt).toBeNull();
    expect(await t.db.paymentEvent.count({ where: { invoiceId: invoice.id } })).toBe(0);
  });
  it("confirmar el reemplazo de un intento sin pagar permite anual y conserva el trial", async () => {
    await startFreeTrial(t.db, ws);
    const before = await sub(); const id = await checkout();
    const pending = await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } });
    const url = await startCheckout(t.db, ws, "test@test.com", "yearly", "https://somosguafra.com/app", undefined, undefined, pending.id);
    expect(url).not.toContain(`preapproval_id=${id}`);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect((await sub()).trialEndsAt).toEqual(before.trialEndsAt);
    expect(await t.db.billingAgreement.count({ where: { workspaceId: ws, status: "pending" } })).toBe(1);
  });
  it("una solicitud ya autorizada no puede reemplazarse usando una confirmación vieja", async () => {
    const id = await checkout(); const pending = await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } });
    agreements.get(id)!.status = "authorized";
    await expect(startCheckout(t.db, ws, "test@test.com", "yearly", "https://somosguafra.com/app", undefined, undefined, pending.id)).rejects.toThrow("ya autorizó");
    expect(agreements.get(id)!.status).toBe("authorized");
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("pedir otro ciclo no cancela automáticamente el checkout abierto", async () => {
    const id = await checkout();
    await expect(checkout("yearly")).rejects.toThrow("otras condiciones");
    expect(agreements.get(id)!.status).toBe("pending");
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
    expect(calls.some(c => c.method === "PUT" && c.body?.status === "cancelled")).toBe(false);
  });
  it("cambiar un cupón tampoco descarta una solicitud automáticamente", async () => {
    const id = await checkout();
    await expect(startCheckout(t.db, ws, "test@test.com", "monthly", "https://somosguafra.com/app", { code: "LOCAL-NEW", percentOff: 10 })).rejects.toThrow("otras condiciones");
    expect(agreements.get(id)!.status).toBe("pending");
    expect(calls.some(c => c.method === "PUT" && c.body?.status === "cancelled")).toBe(false);
  });
  it("un checkout sin autorizar cancelado por el proveedor no da de baja el trial ni envía una baja de la app", async () => {
    await startFreeTrial(t.db, ws);
    const before = await sub();
    const id = await checkout(); agreements.get(id)!.status = "cancelled";
    await applyNotification(t.db, "subscription_preapproval", id);
    expect(await sub()).toEqual(before);
    expect(effectivePlan(await sub())).toBe("PRO");
    expect(await t.db.emailOutbox.count({ where: { workspaceId: ws } })).toBe(0);
  });
  it("descartar expresamente un checkout conserva el trial y es idempotente", async () => {
    await startFreeTrial(t.db, ws);
    const before = await sub(); const id = await checkout();
    expect(await discardPendingCheckout(t.db, ws)).toBe(true);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect(await sub()).toEqual(before);
    expect(await discardPendingCheckout(t.db, ws)).toBe(false);
    expect(calls.filter(c => c.method === "PUT" && c.body?.status === "cancelled")).toHaveLength(1);
    await applyNotification(t.db, "subscription_preapproval", id);
    expect(await sub()).toEqual(before);
    expect(await t.db.emailOutbox.count({ where: { workspaceId: ws } })).toBe(0);
  });
  it("descartar el anual pendiente no cancela el mensual que ya está activo", async () => {
    const monthly = await checkout(); await authorize(monthly); await pay("keep-monthly-discard", monthly);
    const before = await sub(); const annual = await checkout("yearly");
    expect(await discardPendingCheckout(t.db, ws)).toBe(true);
    expect(agreements.get(annual)!.status).toBe("cancelled");
    expect(agreements.get(monthly)!.status).toBe("authorized");
    expect(await sub()).toEqual(before);
    await applyNotification(t.db, "subscription_preapproval", annual);
    expect(await sub()).toEqual(before);
  });
  it("descartar no cancela una solicitud que ya pasó a autorizada en Mercado Pago", async () => {
    const id = await checkout(); agreements.get(id)!.status = "authorized";
    await expect(discardPendingCheckout(t.db, ws)).rejects.toThrow("ya cambió el estado");
    expect(agreements.get(id)!.status).toBe("authorized");
    expect(calls.some(c => c.method === "PUT" && c.body?.status === "cancelled")).toBe(false);
  });
  it("un fallo del proveedor al descartar conserva la solicitud y el trial", async () => {
    await startFreeTrial(t.db, ws);
    const before = await sub(); const id = await checkout(); failCancel = id;
    await expect(discardPendingCheckout(t.db, ws)).rejects.toThrow("Mercado Pago");
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } })).status).toBe("pending");
    expect(agreements.get(id)!.status).toBe("pending");
    expect(await sub()).toEqual(before);
  });
  it("un pago real notificado después de cancelar el checkout conserva su cobertura sin renovar", async () => {
    await startFreeTrial(t.db, ws);
    const trialEnd = (await sub()).trialEndsAt!;
    const id = await checkout(); agreements.get(id)!.status = "cancelled";
    await applyNotification(t.db, "subscription_preapproval", id);
    await pay("settled-after-cancel", id);
    const current = await sub();
    expect(current.status).toBe("CANCELED");
    expect(current.nextPaymentAt).toBeNull();
    expect(current.trialEndsAt).toEqual(trialEnd);
    expect(effectivePlan(current, trialEnd)).toBe("PRO");
  });
  // Integration fixtures use an isolated in-memory PostgreSQL and mocked provider responses.
  it.each(["monthly", "yearly"] as const)("un período gratuito ACTIVE permite contratar %s sin perder días", async (cycle) => {
    const end = new Date(Date.now() + 7 * DAY);
    await t.db.subscription.update({ where: { workspaceId: ws }, data: { provider: "manual", plan: "PRO", status: "ACTIVE", trialEndsAt: end } });
    const id = await checkout(cycle);
    expect(agreements.get(id)!.auto_recurring.start_date).toBe(end.toISOString());
    await authorize(id);
    expect((await sub()).trialEndsAt).toEqual(end);
    expect(publicPlan(await sub(), true)).toMatchObject({ access: "trial", billing: "scheduled", canSubscribe: false, billingCycle: cycle });
  });
  it("cambiar un mensual programado durante el trial a anual conserva el inicio y detiene el mensual", async () => {
    await startFreeTrial(t.db, ws);
    const end = (await sub()).trialEndsAt!;
    const monthly = await checkout(); await authorize(monthly);
    const yearly = await checkout("yearly");
    expect(agreements.get(yearly)!.auto_recurring.start_date).toBe(end.toISOString());
    await authorize(yearly);
    expect(agreements.get(monthly)!.status).toBe("cancelled");
    expect((await sub()).trialEndsAt).toEqual(end);
    expect((await sub()).providerRef).toBe(yearly);
    expect(publicPlan(await sub(), true)).toMatchObject({ access: "trial", billing: "scheduled", billingCycle: "yearly", canSubscribe: false, canUpgradeAnnual: false });
  });
  it("retomar una solicitud conserva importe y cupón sin crear otro acuerdo", async () => {
    await t.db.coupon.create({ data: { code: "LOCAL-CUPON", percentOff: 10 } });
    const url = await startCheckout(t.db, ws, "test@test.com", "yearly", "https://somosguafra.com/app", { code: "LOCAL-CUPON", percentOff: 10 });
    expect(await resumeCheckout(t.db, ws)).toBe(url);
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
    const row = await t.db.billingAgreement.findFirstOrThrow({ where: { workspaceId: ws } });
    expect(row.couponCode).toBe("LOCAL-CUPON");
    expect(Number(row.amount)).toBe(67491);
  });
  it("reserva el último cupo y honra el precio aunque se pause el cupón antes de autorizar", async () => {
    await t.db.coupon.create({ data: { code: "LAST-COUPON", percentOff: 10, maxUses: 1 } });
    const url = await startCheckout(t.db, ws, "test@test.com", "monthly", "https://somosguafra.com/app", { code: "LAST-COUPON", percentOff: 10 });
    const other = await t.db.user.create({ data: { email: `coupon-${++sequence}@audit.invalid`, name: "Fixture", passwordHash: "" } });
    const otherWs = await createWorkspaceForUser(t.db, other.id);
    await expect(startCheckout(t.db, otherWs.id, other.email, "monthly", "https://somosguafra.com/app", { code: "LAST-COUPON", percentOff: 10 })).rejects.toThrow(/cupos/);
    await t.db.coupon.update({ where: { code: "LAST-COUPON" }, data: { active: false, uses: 1 } });
    const id = new URL(url).searchParams.get("preapproval_id")!;
    await authorize(id);
    await authorize(id);
    await pay(`coupon-payment-${++sequence}`, id);
    expect((await sub()).providerRef).toBe(id);
    expect(effectivePlan(await sub())).toBe("PRO");
    expect((await t.db.coupon.findUniqueOrThrow({ where: { code: "LAST-COUPON" } })).uses).toBe(2);
    expect(await t.db.invoice.count({ where: { workspaceId: ws, status: "approved" } })).toBe(1);
  });
  it("dos espacios que compiten por el último cupón crean un solo checkout", async () => {
    const code = "CONCURRENT-COUPON";
    await t.db.coupon.create({ data: { code, percentOff: 10, maxUses: 1 } });
    const u = await t.db.user.create({ data: { email: `coupon-race-${++sequence}@audit.invalid`, name: "Fixture", passwordHash: "" } });
    const other = await createWorkspaceForUser(t.db, u.id);
    const before = calls.filter(c => c.method === "POST").length;
    const results = await Promise.allSettled([ws, other.id].map(space => startCheckout(t.db, space, "fixture@audit.invalid", "monthly", "https://somosguafra.com/app", { code, percentOff: 10 })));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(calls.filter(c => c.method === "POST").length - before).toBe(1);
    expect(await t.db.billingAgreement.count({ where: { couponCode: code } })).toBe(1);
  });
  it("retomar un checkout ya autorizado actualiza el estado y no repite la compra", async () => {
    const id = await checkout(); agreements.get(id)!.status = "authorized";
    expect(await resumeCheckout(t.db, ws)).toBeNull();
    expect((await sub()).providerRef).toBe(id);
    expect(effectivePlan(await sub())).toBe("FREE");
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("recibir el pago antes del webhook de autorización habilita el período correcto", async () => {
    const id = await checkout(); agreements.get(id)!.status = "authorized";
    await pay("out-of-order", id);
    expect(effectivePlan(await sub())).toBe("PRO");
  });
  it("la prueba dura 14 días, es de un solo uso y no pisa pagos", async () => {
    const before = Date.now();
    expect(await startFreeTrial(t.db, ws)).toBe(true);
    expect((await sub()).trialEndsAt!.getTime()).toBeGreaterThanOrEqual(before + 14 * DAY);
    expect(await startFreeTrial(t.db, ws)).toBe(false);
    const id = await checkout(); await authorize(id);
    expect(await startFreeTrial(t.db, ws)).toBe(false);
  });
  it("una autorización en curso impide cambiar a un plan manual", async () => {
    const id = await checkout(); await authorize(id);
    await expect(setManualPlan(t.db, ws, "PRO")).rejects.toThrow("Primero cancelá");
    expect((await sub()).provider).toBe("mercadopago");
    await cancelSubscription(t.db, ws); await setManualPlan(t.db, ws, "PRO");
    expect((await sub()).provider).toBe("manual");
  });
  it("autorizar sin pago no regala Pro; el pago aprobado sí", async () => {
    const id = await checkout(); await authorize(id);
    expect(effectivePlan(await sub())).toBe("FREE");
    await pay("first", id);
    expect(effectivePlan(await sub())).toBe("PRO");
    expect((await sub()).currentPeriodEnd).not.toBeNull();
  });
  it("reutiliza el mismo checkout y evita altas duplicadas", async () => {
    const id = await checkout(); expect(await checkout()).toBe(id);
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("serializa dos solicitudes concurrentes sin crear dos autorizaciones", async () => {
    const result = await Promise.allSettled([checkout(), checkout()]);
    expect(result.filter(r => r.status === "fulfilled").length).toBeGreaterThan(0);
    expect(calls.filter(c => c.method === "POST")).toHaveLength(1);
  });
  it("no cobra antes de la prueba, incluso si le quedan minutos", async () => {
    const end = new Date(Date.now() + 10 * 60_000);
    await t.db.subscription.update({ where: { workspaceId: ws }, data: { plan: "PRO", status: "TRIALING", trialEndsAt: end } });
    const id = await checkout();
    expect(agreements.get(id)!.auto_recurring.start_date).toBe(end.toISOString());
    await authorize(id); await cancelSubscription(t.db, ws);
    expect(effectivePlan(await sub())).toBe("PRO");
    expect(effectivePlan(await sub(), end)).toBe("FREE");
  });
  it("cancelar conserva exactamente el período cubierto y no cobra otro", async () => {
    const id = await checkout(); await authorize(id); await pay("cancel-paid", id);
    const until = (await sub()).currentPeriodEnd!;
    await cancelSubscription(t.db, ws); await cancelSubscription(t.db, ws);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect((await sub()).currentPeriodEnd).toEqual(until);
    expect(effectivePlan(await sub())).toBe("PRO");
    expect(effectivePlan(await sub(), until)).toBe("FREE");
  });
  it("la acción y el webhook de una misma baja crean un solo aviso", async () => {
    const id = await checkout(); await authorize(id); await pay("deduped-cancel", id);
    await cancelSubscription(t.db, ws);
    await applyNotification(t.db, "subscription_preapproval", id);
    await applyNotification(t.db, "subscription_preapproval", id);
    const notices = await t.db.emailOutbox.findMany({ where: { workspaceId: ws, OR: [{ dedupeKey: { endsWith: "-cancelled" } }, { dedupeKey: { startsWith: `billing/${ws}/cancel-` } }] } });
    expect(notices).toHaveLength(1);
    expect(notices[0].dedupeKey).toBe(`billing/${ws}/subscription-${id}-cancelled`);
  });
  it("la intención de baja sobrevive a un fallo del proveedor y puede recuperarse", async () => {
    const id = await checkout(); await authorize(id); failCancel = id;
    await expect(cancelSubscription(t.db, ws)).rejects.toThrow("Mercado Pago");
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } })).cancelRequestedAt).not.toBeNull();
    await expect(checkout()).rejects.toThrow("cancelación anterior");
    failCancel = "";
    await applyNotification(t.db, "subscription_preapproval", id);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } })).cancelRequestedAt).toBeNull();
    expect((await sub()).status).toBe("CANCELED");
  });
  it("la renovación duplicada no suma dos meses", async () => {
    const id = await checkout(); await authorize(id);
    const start = new Date(); await pay("renew", id, "approved", start);
    const until = (await sub()).currentPeriodEnd;
    await applyNotification(t.db, "subscription_authorized_payment", "renew");
    expect((await sub()).currentPeriodEnd).toEqual(until);
    expect(await t.db.invoice.count({ where: { workspaceId: ws } })).toBe(1);
  });
  it("un rechazo no corta otro período pagado ni extiende la fecha", async () => {
    const id = await checkout(); await authorize(id); await pay("good", id);
    const until = (await sub()).currentPeriodEnd!;
    await pay("bad", id, "rejected", until);
    expect((await sub()).currentPeriodEnd).toEqual(until);
    // El período no cambia. Mercado Pago puede reintentar: el acceso sigue 3 días y después se corta.
    expect(effectivePlan(await sub(), until)).toBe("PRO");
    expect(effectivePlan(await sub(), new Date(until.getTime() + 3 * 864e5))).toBe("FREE");
  });
  it("un pago todavía pendiente impide contratar de nuevo incluso después de cancelar el contrato", async () => {
    const id = await checkout(); await authorize(id); await pay("still-pending", id, "in_process");
    await cancelSubscription(t.db, ws);
    const posts = calls.filter(c => c.method === "POST").length;
    await expect(checkout()).rejects.toThrow("pago pendiente");
    expect(calls.filter(c => c.method === "POST")).toHaveLength(posts);
    payments.get("still-pending")!.payment.status = "rejected";
    await applyNotification(t.db, "subscription_authorized_payment", "still-pending");
    expect(await checkout()).not.toBe(id);
  });
  it("una devolución total revoca su período", async () => {
    const id = await checkout(); await authorize(id); await pay("refund", id);
    payments.get("refund")!.payment.status = "refunded";
    await applyNotification(t.db, "payment", "real-refund");
    expect(effectivePlan(await sub())).toBe("FREE");
  });
  it("una devolución parcial mantiene el período y conserva el importe devuelto", async () => {
    const id = await checkout(); await authorize(id); await pay("partial", id);
    const until = (await sub()).currentPeriodEnd;
    payments.get("partial")!.refunded = 1000;
    await applyNotification(t.db, "subscription_authorized_payment", "partial");
    expect((await sub()).currentPeriodEnd).toEqual(until);
    expect(Number((await t.db.invoice.findUniqueOrThrow({ where: { providerRef: "partial" } })).refundedAmount)).toBe(1000);
    expect(await t.db.emailOutbox.count({ where: { workspaceId: ws, subject: "Reembolso parcial · somosguafra Pro" } })).toBe(1);
  });
  it("un aprobado atrasado sin versión no revierte un reembolso final", async () => {
    const id = await checkout(); await authorize(id); await pay("terminal", id);
    payments.get("terminal")!.payment.status = "refunded";
    await applyNotification(t.db, "subscription_authorized_payment", "terminal");
    payments.get("terminal")!.payment.status = "approved";
    await applyNotification(t.db, "subscription_authorized_payment", "terminal");
    expect(effectivePlan(await sub())).toBe("FREE");
  });
  it("devolver un pago anterior no revoca una renovación válida", async () => {
    const id = await checkout(); await authorize(id); await pay("old", id, "approved", new Date(Date.now() - 40 * DAY)); await pay("new", id);
    const until = (await sub()).currentPeriodEnd;
    payments.get("old")!.payment.status = "refunded";
    await applyNotification(t.db, "subscription_authorized_payment", "old");
    expect((await sub()).currentPeriodEnd).toEqual(until);
  });
  it("un contracargo no deja acceso indefinido", async () => {
    const id = await checkout(); await authorize(id); await pay("chargeback", id);
    payments.get("chargeback")!.payment.status = "charged_back";
    await applyNotification(t.db, "subscription_authorized_payment", "chargeback");
    expect(effectivePlan(await sub())).toBe("FREE");
  });
  it("pasar a anual empieza al terminar lo pagado y cancela mensual", async () => {
    const monthly = await checkout(); await authorize(monthly); await pay("monthly", monthly);
    const until = (await sub()).currentPeriodEnd!;
    const yearly = await checkout("yearly");
    expect(agreements.get(yearly)!.auto_recurring.start_date).toBe(until.toISOString());
    await authorize(yearly);
    expect(agreements.get(monthly)!.status).toBe("cancelled");
    await applyNotification(t.db, "subscription_preapproval", monthly);
    expect((await sub()).providerRef).toBe(yearly);
    expect((await sub()).currentPeriodEnd).toEqual(until);
    await pay("annual", yearly, "approved", until);
    expect((await sub()).currentPeriodEnd).toEqual(paidUntil(until, "yearly"));
  });
  it("si no se puede detener el acuerdo anterior no confirma el cambio", async () => {
    const monthly = await checkout(); await authorize(monthly); await pay("switch", monthly);
    const yearly = await checkout("yearly"); failCancel = monthly;
    await expect(authorize(yearly)).rejects.toThrow("Mercado Pago");
    expect((await sub()).providerRef).toBe(monthly);
    expect(agreements.get(monthly)!.status).toBe("authorized");
    expect(agreements.get(yearly)!.status).toBe("cancelled");
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: monthly } })).cancelRequestedAt).toBeNull();
    // A cancelled provider contract is terminal. Retry with a new request, never revive the old ID.
    failCancel = ""; const retry = await checkout("yearly"); await authorize(retry);
    expect((await sub()).providerRef).toBe(retry);
  });
  it("un webhook viejo no revive un acuerdo cancelado", async () => {
    const id = await checkout(); await authorize(id); await cancelSubscription(t.db, ws);
    agreements.get(id)!.status = "authorized";
    await applyNotification(t.db, "subscription_preapproval", id);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect((await sub()).status).toBe("CANCELED");
  });
  it("recupera una baja si la base falla después del PUT confirmado sin duplicar el período ni los eventos", async () => {
    const id = await checkout(); await authorize(id); await pay("crash-after-cancel", id);
    const until = (await sub()).currentPeriodEnd;
    const original = t.db.$transaction.bind(t.db);
    const transaction = vi.spyOn(t.db, "$transaction");
    transaction.mockImplementationOnce(original as any).mockRejectedValueOnce(new Error("fixture database outage after provider PUT"));
    try { await expect(cancelSubscription(t.db, ws)).rejects.toThrow("fixture database outage"); }
    finally { transaction.mockRestore(); }
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } })).cancelRequestedAt).not.toBeNull();
    await applyNotification(t.db, "subscription_preapproval", id);
    expect((await sub()).status).toBe("CANCELED");
    expect((await sub()).currentPeriodEnd).toEqual(until);
    expect((await t.db.billingAgreement.findUniqueOrThrow({ where: { providerRef: id } })).cancelRequestedAt).toBeNull();
    expect(await t.db.invoice.count({ where: { workspaceId: ws } })).toBe(1);
  });
  it("un reembolso tardío actualiza el ledger archivado sin recrear acceso ni enviar avisos al usuario eliminado", async () => {
    const id = await checkout(); await authorize(id); await pay("archived-refund", id);
    await deleteAccount(t.db, userId);
    expect(await t.db.user.findUnique({ where: { id: userId } })).toBeNull();
    expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws } })).archivedAt).not.toBeNull();
    payments.get("archived-refund")!.payment.status = "refunded";
    payments.get("archived-refund")!.refunded = 7499;
    await applyNotification(t.db, "subscription_authorized_payment", "archived-refund");
    expect((await t.db.invoice.findUniqueOrThrow({ where: { providerRef: "archived-refund" } })).status).toBe("refunded");
    expect(await t.db.paymentEvent.count({ where: { invoice: { workspaceId: ws } } })).toBe(2);
    expect(await t.db.subscription.findUnique({ where: { workspaceId: ws } })).toBeNull();
    expect(await t.db.emailOutbox.count({ where: { workspaceId: ws } })).toBe(0);
  });
  it("verifica importe y moneda antes de habilitar Pro", async () => {
    const id = await checkout(); await authorize(id);
    payments.set("wrong", { id: "wrong", preapproval_id: id, transaction_amount: 1, currency_id: "ARS", debit_date: new Date().toISOString(), payment: { status: "approved" } });
    await expect(applyNotification(t.db, "subscription_authorized_payment", "wrong")).rejects.toThrow("no coincide");
    expect(effectivePlan(await sub())).toBe("FREE");
  });
  it("al borrar desde administración detiene todos los cobros", async () => {
    const id = await checkout(); await authorize(id); await pay("deleted", id);
    await deleteAccount(t.db, userId);
    expect(agreements.get(id)!.status).toBe("cancelled");
    expect(await t.db.user.findUnique({ where: { id: userId } })).toBeNull();
  });
  it("un fallo de cancelación impide borrar la cuenta y conserva el vínculo", async () => {
    const id = await checkout(); await authorize(id); failCancel = id;
    await expect(deleteAccount(t.db, userId)).rejects.toThrow("Mercado Pago");
    expect(await sub()).not.toBeNull();
    expect(await t.db.user.findUnique({ where: { id: userId } })).not.toBeNull();
    await expect(checkout()).rejects.toThrow("proceso de baja");
  });
});

describe("fechas y límites exactos", () => {
  it("respeta el día local del proveedor cuando el débito cruza medianoche UTC", () => {
    expect(paidUntil(new Date("2027-02-28T23:00:00-03:00"), "monthly", -180).toISOString()).toBe("2027-03-29T02:00:00.000Z");
  });
  it("usa el próximo débito informado por el proveedor y no lo mueve por un reenvío", async () => {
    const id = await checkout(); await authorize(id);
    const start = new Date("2027-02-28T23:00:00-03:00"), next = new Date("2027-03-28T23:00:00-03:00");
    agreements.get(id)!.next_payment_date = next.toISOString();
    await pay("provider-period", id, "approved", start);
    expect((await sub()).currentPeriodEnd).toEqual(next);
    agreements.get(id)!.next_payment_date = "2027-04-29T02:00:00Z";
    await applyNotification(t.db, "subscription_authorized_payment", "provider-period");
    expect((await sub()).currentPeriodEnd).toEqual(next);
  });
  it.each([["2027-01-31", "monthly", "2027-02-28"], ["2028-01-31", "monthly", "2028-02-29"], ["2028-02-29", "yearly", "2029-02-28"], ["2026-12-31", "monthly", "2027-01-31"]])("%s + %s termina %s", (from, cycle, until) => {
    expect(paidUntil(new Date(`${from}T15:42:00Z`), cycle).toISOString()).toBe(`${until}T15:42:00.000Z`);
  });
  it("un ACTIVE de MP vencido hace 3 días es Gratis; una concesión manual permanente sigue Pro", () => {
    const now = new Date();
    expect(effectivePlan({ plan: "PRO", status: "ACTIVE", provider: "mercadopago", trialEndsAt: null, currentPeriodEnd: new Date(now.getTime() - 3 * 864e5) }, now)).toBe("FREE");
    expect(effectivePlan({ plan: "PRO", status: "ACTIVE", provider: "manual", trialEndsAt: null }, now)).toBe("PRO");
  });
});
