import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { overview } from "@/server/admin-metrics";
import type { Db } from "@/server/ledger";
let t: Awaited<ReturnType<typeof startTestDb>>;
const now = new Date("2026-11-30T15:00:00Z"), start = new Date("2026-10-20"), end = new Date("2026-12-20");
beforeAll(async () => {
  t = await startTestDb();
  await t.db.workspace.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ id: `overview-${String(i).padStart(4, "0")}`, name: "Espacio ficticio" })) });
  await t.db.workspace.createMany({ data: ["paid", "canceled", "archived", "trial", "gift", "pending"].map(key => ({ id: `z-${key}`, name: key, archivedAt: key === "archived" ? now : null })) });
  await t.db.workspace.create({ data: { id: "internal", name: "Interno", excludeFromMetrics: true } });
  await t.db.subscription.createMany({ data: [
    { workspaceId: "z-paid", plan: "PRO", status: "ACTIVE", provider: "mercadopago", providerRef: "paid-ref", currentPeriodEnd: new Date("2027-10-20") },
    { workspaceId: "z-canceled", plan: "PRO", status: "CANCELED", provider: "mercadopago", providerRef: "canceled-ref", currentPeriodEnd: end, canceledAt: now },
    { workspaceId: "z-trial", plan: "PRO", status: "TRIALING", trialEndsAt: end },
    { workspaceId: "z-gift", plan: "PRO", status: "ACTIVE" },
    { workspaceId: "internal", plan: "PRO", status: "ACTIVE" },
  ] });
  for (const key of ["paid", "canceled", "archived"]) await t.db.invoice.create({ data: { workspaceId: `z-${key}`, provider: "fixture", providerRef: `${key}-invoice`, status: "approved", amount: key === "paid" ? "120000" : "7499", currency: "ARS", paidAt: start, periodStart: start, periodEnd: key === "paid" ? new Date("2027-10-20") : end } });
  await t.db.billingAgreement.createMany({ data: [
    { workspaceId: "z-paid", providerRef: "paid-ref", cycle: "yearly", amount: "120000", status: "authorized", startsAt: start, createdAt: start },
    { workspaceId: "z-paid", providerRef: "new-pending-ref", cycle: "monthly", amount: "999999", status: "pending", createdAt: now },
    { workspaceId: "z-pending", providerRef: "pending-ref", cycle: "monthly", amount: "7499", status: "pending" },
  ] });
}, 60_000);
afterAll(async () => { await t?.stop(); });
it("conserva cobertura paga, contrato vigente, bajas, pruebas e intentos aunque estén al final del listado", async () => {
  const r = await overview(t.db, { monthly: 1, yearly: 1 }, now);
  expect(r).toMatchObject({ users: 0, paid: 2, gifted: 1, trials: 1, mrr: 10000, mrrUnknown: 0, startingPaid: 3, lostPaid: 1, renewalOff: 1, pending: 2, unverifiable: 0 });
  expect(r.churn).toBeCloseTo(100 / 3, 10);
  expect(r.conversion).toBeCloseTo(2 / 506 * 100, 10);
});
it("ninguna lectura trae más de doscientos espacios y no omite ni repite ninguno", async () => {
  const sizes: number[] = [], seen = new Set<string>();
  const db = t.db.$extends({ query: { workspace: { async findMany({ args, query }) {
    const rows = await query(args); sizes.push(rows.length);
    // El test observa ids además del select para verificar los límites de página.
    for (const row of rows) if (typeof row.id === "string") { expect(seen.has(row.id)).toBe(false); seen.add(row.id); }
    return rows;
  } } } }) as unknown as Db;
  const r = await overview(db, { monthly: 1, yearly: 1 }, now);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(200);
  expect(seen.size).toBe(507);
  expect(r.mrr).toBe(10000);
});
it("fallar al leer otra página no devuelve métricas parciales como si estuvieran completas", async () => {
  let calls = 0;
  const db = t.db.$extends({ query: { workspace: { async findMany({ args, query }) {
    if (++calls === 2) throw Error("overview-page-failure-fixture");
    return query(args);
  } } } }) as unknown as Db;
  await expect(overview(db, { monthly: 1, yearly: 1 }, now)).rejects.toThrow("overview-page-failure-fixture");
  expect((await overview(t.db, { monthly: 1, yearly: 1 }, now)).mrr).toBe(10000);
});
