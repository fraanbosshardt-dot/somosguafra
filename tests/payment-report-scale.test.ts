import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { revenueByMonth } from "@/server/admin-metrics";
import { financeReport } from "@/server/company-finance";
import { paymentMonths } from "@/server/payment-report";
import type { Db } from "@/server/ledger";

let t: Awaited<ReturnType<typeof startTestDb>>;
const now = new Date("2026-11-30T15:00:00Z");
beforeAll(async () => {
  t = await startTestDb();
  const ws = await t.db.workspace.create({ data: { name: "Negocio ficticio" } });
  const excluded = await t.db.workspace.create({ data: { name: "Pruebas excluidas", excludeFromMetrics: true } });
  const archived = await t.db.workspace.create({ data: { name: "Historia conservada", archivedAt: now } });
  await t.db.invoice.createMany({ data: Array.from({ length: 1200 }, (_, i) => ({ id: `scale-invoice-${i}`, workspaceId: ws.id, provider: "fixture", providerRef: `scale-provider-${i}`, amount: "10.01", currency: "ARS", status: "approved", paidAt: new Date("2026-10-15"), netAmount: "9.00", releaseStatus: i % 2 ? "released" : "pending" })) });
  await t.db.paymentEvent.createMany({ data: Array.from({ length: 1200 }, (_, i) => ({ invoiceId: `scale-invoice-${i}`, key: `scale-payment-${i}`, kind: "gross", amount: "10.01", currency: "ARS", occurredAt: new Date("2026-10-15"), estimatedDate: i < 30 })) });
  for (const [id, workspaceId] of [["special", ws.id], ["excluded", excluded.id], ["archived", archived.id]] as const) await t.db.invoice.create({ data: { id, workspaceId, provider: "fixture", providerRef: id, amount: "100", currency: "ARS", status: "refunded" } });
  const event = (key: string, kind: string, amount: string, currency: string, date: string, invoiceId = "special", estimatedDate = false) => ({ key, kind, amount, currency, occurredAt: new Date(date), invoiceId, estimatedDate });
  await t.db.paymentEvent.createMany({ data: [
    event("refund-1", "refund", "12.34", "ARS", "2026-11-02"),
    event("refund-2", "refund", "7.66", "ARS", "2026-11-03", "special", true),
    event("chargeback", "chargeback", "100", "ARS", "2026-11-04"),
    event("recovery", "recovery", "40", "ARS", "2026-11-05"),
    event("usd-1", "gross", "2.25", "USD", "2026-11-06"),
    event("usd-2", "gross", "0.75", "USD", "2026-11-07"),
    event("unknown-1", "gross", "10", "EUR", "2026-11-08", "special", true),
    event("unknown-2", "refund", "2", "EUR", "2026-11-09"),
    event("excluded", "gross", "99999", "ARS", "2026-11-10", "excluded", true),
    event("archived", "gross", "50", "ARS", "2026-11-10", "archived"),
    event("old", "gross", "333", "ARS", "2026-05-31T23:59:59Z"),
    event("future", "gross", "444", "ARS", "2026-12-01"),
  ] });
  await t.db.exchangeRate.create({ data: { workspaceId: null, base: "USD", quote: "ARS", kind: "fixture", sell: "1000", source: "fixture", fetchedAt: now } });
  await t.db.companyExpense.createMany({ data: [
    { name: "Pesos demo", amount: "200", currency: "ARS", paidAt: new Date("2026-11-10") },
    { name: "Dólares demo", amount: "1", currency: "USD", paidAt: new Date("2026-11-10") },
    { name: "Sin cotización", amount: "1", currency: "EUR", paidAt: new Date("2026-11-10") },
  ] });
}, 60_000);
afterAll(async () => { await t?.stop(); });

it("conserva importes, cantidad de eventos y mes de cada reversión", async () => {
  const rows = await revenueByMonth(t.db, 6, now);
  expect(rows.map(r => r.key)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  expect(rows.find(r => r.key === "2026-10")).toMatchObject({ n: 12012, count: 1200 });
  expect(rows.find(r => r.key === "2026-11")).toMatchObject({ n: 2970, count: 9 });
});
it("Finanzas mantiene desconocidos, fechas estimadas, netos y paginación de comprobantes", async () => {
  const report = await financeReport(t.db, now);
  expect(report.months.find(r => r.key === "2026-10")?.gross).toBeCloseTo(12012, 6);
  expect(report.months.find(r => r.key === "2026-10")?.estimatedDates).toBe(30);
  expect(report.months.find(r => r.key === "2026-11")).toMatchObject({ gross: 3050, reversed: 80, expenses: 1200, unknown: 3, estimatedDates: 2 });
  expect(report).toMatchObject({ knownNet: 10800, available: 5400, pendingRelease: 5400, missing: 0, invoiceTotal: 1202, truncated: true });
  expect(report.invoices).toHaveLength(50);
  expect(report.expenses).toHaveLength(3);
});
it("los dos resúmenes no cargan eventos individuales para calcular sus totales", async () => {
  let individual = 0;
  const db = t.db.$extends({ query: { paymentEvent: { async findMany({ args, query }) { const rows = await query(args); individual += rows.length; return rows; } } } }) as unknown as Db;
  await revenueByMonth(db, 6, now);
  await financeReport(db, now);
  expect(individual).toBe(0);
});
it("agrupa por mes, moneda, tipo y fecha estimada sin perder la cantidad original", async () => {
  const groups = await paymentMonths(t.db, new Date("2026-06-01"));
  expect(groups).toHaveLength(11);
  expect(groups.reduce((n, g) => n + Number(g.count), 0)).toBe(1210);
  const estimated = groups.find(g => g.month === "2026-10" && g.estimatedDate);
  expect(Number(estimated?.count)).toBe(30);
  expect(estimated?.amount.toFixed(2)).toBe("300.30");
  expect(groups.some(g => g.month === "2026-05")).toBe(false);
  expect(groups.find(g => g.month === "2026-12")?.amount.toFixed(2)).toBe("444.00");
});
it("sin eventos en la ventana devuelve meses en cero y conserva el historial paginado", async () => {
  const later = new Date("2028-01-15");
  expect(await paymentMonths(t.db, new Date("2027-08-01"))).toEqual([]);
  const rows = await revenueByMonth(t.db, 6, later);
  expect(rows).toHaveLength(6);
  expect(rows.every(r => r.n === 0 && r.count === 0)).toBe(true);
  const report = await financeReport(t.db, later);
  expect(report.months.every(r => r.gross === 0 && r.reversed === 0 && r.expenses === 0 && r.unknown === 0 && r.estimatedDates === 0)).toBe(true);
  expect(report.invoices).toHaveLength(50);
  expect(report.knownNet).toBe(10800);
});
