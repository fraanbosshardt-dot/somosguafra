import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { planPaymentContext } from "@/server/plan-payment-context";
import { publicPlan } from "@/server/public-plan";
let t: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => { t = await startTestDb(); });
afterAll(async () => { await t.stop(); });
const now = new Date("2026-12-02T12:00:00Z");
async function fixture() {
  const w = await t.db.workspace.create({ data: { name: "Contexto de pagos ficticio" } });
  const oldRef = `${w.id}-previous`, currentRef = `${w.id}-current`;
  await t.db.invoice.create({ data: { workspaceId: w.id, provider: "mercadopago", providerRef: `${w.id}-old-payment`, agreementRef: oldRef, amount: "7499", currency: "ARS", status: "rejected", periodStart: new Date("2027-01-01") } });
  await t.db.invoice.create({ data: { workspaceId: w.id, provider: "mercadopago", providerRef: `${w.id}-current-payment`, agreementRef: currentRef, amount: "7499", currency: "ARS", status: "approved", periodStart: new Date("2026-12-01") } });
  const sub = { plan: "PRO", status: "ACTIVE", provider: "mercadopago", providerRef: currentRef, billingCycle: "monthly", trialEndsAt: null, currentPeriodEnd: new Date("2027-01-01") };
  return { ws: w.id, oldRef, currentRef, sub };
}
it("does not classify the active contract as overdue because a previous contract was rejected", async () => {
  const f = await fixture(), agreement = { status: "authorized", providerRef: f.currentRef, cycle: "monthly" };
  const context = await planPaymentContext(t.db, f.ws, f.sub, agreement);
  expect(context.lastPaymentStatus).toBe("approved");
  expect(publicPlan(f.sub, true, now, { ...context, agreement })).toMatchObject({ billing: "active", paymentIssue: false, canUpgradeAnnual: true });
});
it("keeps the current contract payment separate from a new pending annual agreement", async () => {
  const f = await fixture(), agreement = { status: "pending", providerRef: `${f.ws}-next-annual`, cycle: "yearly", checkoutUrl: "https://www.mercadopago.com.ar/fixture" };
  await t.db.invoice.create({ data: { workspaceId: f.ws, provider: "mercadopago", providerRef: `${f.ws}-next-payment`, agreementRef: agreement.providerRef, amount: "74990", currency: "ARS", status: "in_mediation" } });
  const context = await planPaymentContext(t.db, f.ws, f.sub, agreement);
  expect(context).toEqual({ lastPaymentStatus: "approved", checkoutPaymentStatus: "in_mediation", paymentInFlight: true });
  expect(publicPlan(f.sub, true, now, { ...context, agreement })).toMatchObject({ paymentProcessing: true, canResumeCheckout: false, canDiscardCheckout: false, canChoosePlan: false });
});
it("uses the new agreement when the former subscription is canceled, preserving missing-reference payment protection", async () => {
  const f = await fixture();
  const agreement = { status: "pending", providerRef: f.currentRef };
  expect((await planPaymentContext(t.db, f.ws, { ...f.sub, status: "CANCELED", providerRef: f.oldRef }, agreement)).lastPaymentStatus).toBe("approved");
  const orphan = await t.db.workspace.create({ data: { name: "Pago sin acuerdo asociado" } });
  await t.db.invoice.create({ data: { workspaceId: orphan.id, provider: "mercadopago", providerRef: `${orphan.id}-payment`, amount: "7499", currency: "ARS", status: "in_process" } });
  const orphanContext = await planPaymentContext(t.db, orphan.id, null, null);
  expect(orphanContext.lastPaymentStatus).toBe("in_process");
  expect(publicPlan(null, true, now, orphanContext)).toMatchObject({ billing: "pending", paymentProcessing: true, canChoosePlan: false, canSubscribe: false, canResumeCheckout: false });
});
it("preserves a rejected renewal of the current contract and never reads another workspace", async () => {
  const f = await fixture();
  await t.db.invoice.updateMany({ where: { workspaceId: f.ws, agreementRef: f.currentRef }, data: { status: "rejected" } });
  const context = await planPaymentContext(t.db, f.ws, f.sub, { status: "authorized", providerRef: f.currentRef });
  expect(publicPlan(f.sub, true, now, context)).toMatchObject({ billing: "past_due", paymentIssue: true, canUpgradeAnnual: false });
  const other = await t.db.workspace.create({ data: { name: "Otro espacio" } });
  expect(await planPaymentContext(t.db, other.id, f.sub, { status: "pending", providerRef: f.currentRef })).toEqual({ lastPaymentStatus: null, checkoutPaymentStatus: null, paymentInFlight: false });
});
it("a pending renewal preserves paid access and cancellation while blocking another annual purchase", async () => {
  const f = await fixture(), agreement = { status: "authorized", providerRef: f.currentRef, cycle: "monthly" };
  await t.db.invoice.create({ data: { workspaceId: f.ws, provider: "mercadopago", providerRef: `${f.ws}-renewal`, agreementRef: f.currentRef, status: "pending", amount: "7499", currency: "ARS", periodStart: new Date("2027-01-01") } });
  const context = await planPaymentContext(t.db, f.ws, f.sub, agreement);
  expect(publicPlan(f.sub, true, now, { ...context, agreement })).toMatchObject({ access: "paid", billing: "active", paymentProcessing: true, canSubscribe: false, canUpgradeAnnual: false, canCancel: true });
});
