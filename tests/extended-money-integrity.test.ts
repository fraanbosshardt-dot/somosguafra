import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { createAccount } from "@/server/ledger";
import { createGoal, editGoal, addContribution } from "@/server/planning";
import { createInvestment, investmentMove, addValuation, createAsset, createHolding, holdingTrade } from "@/server/wealth";
import { previewImport, applyImport, autoMap, type ImportPreview } from "@/server/io";
import { createDebt, cancelDebt, payDebtOnAccount, prepayDebt, refinanceDebt } from "@/server/debts";
import { createCard, cardPurchase, cardRefund, addSubscription, loadStatement } from "@/server/cards";
import { createRule, changeRuleFrom } from "@/server/recurring";
import { dec } from "@/lib/money";
import { createGrainSale, setGrainStock } from "@/server/grain";

vi.mock("@/server/quotes", async (original) => ({ ...await original<typeof import("@/server/quotes")>(), lookupTicker: async () => ({ ticker: "BTC", quoteId: null, currency: "USD", price: null }) }));
let t: Awaited<ReturnType<typeof startTestDb>>, seq = 0;
const date = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function setup() {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: `extended-${seq++}@audit.invalid`, passwordHash: "disabled" });
  const btc = await createAccount(t.db, workspace.id, { name: "BTC", type: "SAVINGS", currency: "BTC", initialBalance: "10", initialDate: date });
  const ars = await createAccount(t.db, workspace.id, { name: "Pesos", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  return { ws: workspace.id, btc, ars };
}
it("Agro rechaza importes BTC no representables antes de crear ventas, cobros o stock", async () => {
  const s = await setup();
  const base = { grain: "Soja", tonnes: "1", pricePerTonne: "1", priceCurrency: "BTC", taxPct: "0", otherDeductions: "0", saleDate: date, collectDate: date, accountId: s.btc.id, collected: false };
  for (const bad of [{ pricePerTonne: "0.015" }, { otherDeductions: "0.015" }, { tonnes: "0.015" }, { taxPct: "0.1" }]) {
    await expect(createGrainSale(t.db, s.ws, { ...base, ...bad })).rejects.toThrow(/precisión/);
  }
  await expect(setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "1", pricePerTonne: "0.015", currency: "BTC" })).rejects.toThrow(/precisión/);
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.grainStock.count({ where: { workspaceId: s.ws } })).toBe(0);
  const sale = await createGrainSale(t.db, s.ws, { ...base, tonnes: "0.25", replacePlanned: false });
  expect((await t.db.obligation.findUniqueOrThrow({ where: { id: sale.obligationId! } })).amount.toFixed(2)).toBe("0.25");
});
it("objetivos rechazan meta, aporte inicial y aporte mensual BTC no representables sin modificar datos", async () => {
  const s = await setup(), base = { name: "Meta", currency: "BTC", target: "2", monthly: "0.25", saved: "0", targetDate: null, today: date };
  for (const bad of [{ target: "1.001" }, { monthly: "0.015" }, { saved: "0.015" }]) {
    await expect(createGoal(t.db, s.ws, { ...base, ...bad })).rejects.toThrow(/precisión/);
  }
  expect(await t.db.goal.count({ where: { workspaceId: s.ws } })).toBe(0);
  const g = await createGoal(t.db, s.ws, base);
  await expect(addContribution(t.db, s.ws, g.id, "0.015", date)).rejects.toThrow(/precisión/);
  await expect(editGoal(t.db, s.ws, g.id, { name: "Otro", target: "1.001", monthly: null, targetDate: null })).rejects.toThrow(/precisión/);
  expect((await t.db.goal.findUniqueOrThrow({ where: { id: g.id } })).name).toBe("Meta");
  expect(await t.db.goalContribution.count({ where: { goalId: g.id } })).toBe(0);
});
it("inversiones y bienes validan importes BTC pero conservan cantidades de ocho decimales", async () => {
  const s = await setup();
  const inv = await createInvestment(t.db, s.ws, { name: "Prueba", kind: "Otra", currency: "BTC" });
  await expect(investmentMove(t.db, s.ws, { investmentId: inv.id, kind: "CONTRIBUTION", accountId: s.btc.id, amount: "0.015", date })).rejects.toThrow(/precisión/);
  await expect(addValuation(t.db, s.ws, { investmentId: inv.id, value: "0.015", date })).rejects.toThrow(/precisión/);
  await expect(createAsset(t.db, s.ws, { name: "Bien", kind: "Otro", currency: "BTC", value: "0.015", date })).rejects.toThrow(/precisión/);
  expect(await t.db.asset.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
  const holding = await createHolding(t.db, s.ws, { assetClass: "CRYPTO", ticker: "BTC", quantity: "0.00000001", total: "10", currency: "USD", date });
  expect((await t.db.investmentMovement.findFirstOrThrow({ where: { investmentId: holding.id } })).quantity?.toFixed(8)).toBe("0.00000001");
});
it("alta de tenencia fallida no deja inversión huérfana ni movimientos", async () => {
  const s = await setup();
  await expect(createHolding(t.db, s.ws, { assetClass: "CRYPTO", ticker: "BTC", quantity: "1", total: "10", currency: "USD", accountId: s.ars.id, date })).rejects.toThrow(/USD/);
  expect(await t.db.investment.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("una cantidad con más de ocho decimales se rechaza en lugar de truncarse", async () => {
  const s = await setup();
  const inv = await createInvestment(t.db, s.ws, { name: "BTC", kind: "Cripto", currency: "USD" });
  await expect(holdingTrade(t.db, s.ws, { investmentId: inv.id, side: "BUY", quantity: "0.000000001", total: "1", date })).rejects.toThrow(/decimales/);
  expect(await t.db.investmentMovement.count({ where: { investmentId: inv.id } })).toBe(0);
});
it("preview BTC señala precisión inválida y confirmar filas manipuladas revierte todo el lote", async () => {
  const s = await setup(), text = "Fecha;Concepto;Importe\n01/11/2026;Fracción;0,015";
  const p = await previewImport(t.db, s.ws, s.btc.id, text, autoMap(text));
  expect(p.ok).toHaveLength(0); expect(p.errors[0].reason).toMatch(/precisión/);
  const forged: ImportPreview = { ok: ["1", "0.015"].map((amount, i) => ({ date, description: "Demo", amount: dec(amount), category: "", key: `test-${i}` })), errors: [], duplicates: 0 };
  await expect(applyImport(t.db, s.ws, s.btc.id, "demo.csv", forged)).rejects.toThrow(/precisión/);
  expect(await t.db.importBatch.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("desembolso de deuda exige cuenta de la misma moneda", async () => {
  const s = await setup();
  await expect(createDebt(t.db, s.ws, { creditor: "Demo", kind: "Personal", principal: "100", currency: "USD", system: "NO_INTEREST", installments: 2, startDate: date, firstDue: date, accountId: s.ars.id })).rejects.toThrow(/moneda|USD/);
  expect(await t.db.debt.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("deudas rechazan importes BTC no representables en alta, pagos y refinanciación", async () => {
  const s = await setup(), base = { creditor: "Demo", kind: "Personal", principal: "2", currency: "BTC", system: "NO_INTEREST" as const, installments: 2, startDate: date, firstDue: date };
  await expect(createDebt(t.db, s.ws, { ...base, principal: "1.001" })).rejects.toThrow(/precisión/);
  const debt = await createDebt(t.db, s.ws, base);
  await expect(cancelDebt(t.db, s.ws, { debtId: debt.id, accountId: s.btc.id, amount: "0.015", date })).rejects.toThrow(/precisión/);
  const openDebt = await createDebt(t.db, s.ws, { ...base, system: "NONE" });
  await expect(payDebtOnAccount(t.db, s.ws, { debtId: openDebt.id, accountId: s.btc.id, amount: "0.015", date })).rejects.toThrow(/precisión/);
  await expect(prepayDebt(t.db, s.ws, { debtId: debt.id, accountId: s.btc.id, amount: "0.015", date, mode: "cuota" })).rejects.toThrow(/precisión/);
  await expect(refinanceDebt(t.db, s.ws, { debtId: debt.id, principal: "1.001", installments: 2, firstDue: date, date })).rejects.toThrow(/precisión/);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("tarjetas no redondean silenciosamente importes BTC en consumos, cargos y resumen", async () => {
  const s = await setup(), base = { issuer: "Demo", name: "Tarjeta", limit: "10", currency: "BTC", closingDay: 10, dueDay: 20, startDate: date };
  await expect(createCard(t.db, s.ws, { ...base, monthlyFee: "0.015" })).rejects.toThrow(/precisión/);
  const card = await createCard(t.db, s.ws, base);
  await expect(cardPurchase(t.db, s.ws, { cardId: card.id, description: "Demo", amount: "0.015", date })).rejects.toThrow(/precisión/);
  await expect(cardRefund(t.db, s.ws, { cardId: card.id, description: "Demo", amount: "0.015", date })).rejects.toThrow(/precisión/);
  await expect(addSubscription(t.db, s.ws, { cardId: card.id, description: "Demo", amount: "0.015", dayOfMonth: 2, startDate: date })).rejects.toThrow(/precisión/);
  await expect(loadStatement(t.db, s.ws, { cardId: card.id, closingDate: date, dueDate: new Date("2026-11-20"), total: "1", minimum: "0.015" })).rejects.toThrow(/precisión/);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("cambiar una recurrencia de pago a cobro exige corregir su categoría y conserva la versión si falla", async () => {
  const s = await setup();
  const expense = await t.db.category.findFirstOrThrow({ where: { workspaceId: s.ws, kind: "EXPENSE" } });
  const income = await t.db.category.findFirstOrThrow({ where: { workspaceId: s.ws, kind: "INCOME" } });
  const r = await createRule(t.db, s.ws, { description: "Demo", direction: "PAYABLE", amount: "10", currency: "ARS", accountId: s.ars.id, categoryId: expense.id, frequency: "MONTHLY", startDate: date });
  await expect(changeRuleFrom(t.db, s.ws, r.id, new Date("2026-12-01"), { direction: "RECEIVABLE" })).rejects.toThrow(/categoría/);
  expect((await t.db.recurringRule.findUniqueOrThrow({ where: { id: r.id } })).endDate).toBeNull();
  const next = await changeRuleFrom(t.db, s.ws, r.id, new Date("2026-12-01"), { direction: "RECEIVABLE", categoryId: income.id });
  expect(next.categoryId).toBe(income.id); expect(next.direction).toBe("RECEIVABLE");
});
it("dos ventas simultáneas no pueden consumir más unidades que las disponibles", async () => {
  const s = await setup();
  const inv = await createInvestment(t.db, s.ws, { name: "Tenencia", kind: "Cripto", currency: "USD" });
  await holdingTrade(t.db, s.ws, { investmentId: inv.id, side: "BUY", quantity: "1", total: "10", date });
  const results = await Promise.allSettled([1, 2].map(() => holdingTrade(t.db, s.ws, { investmentId: inv.id, side: "SELL", quantity: "0.75", total: "8", date })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await t.db.investmentMovement.count({ where: { investmentId: inv.id, kind: "SELL" } })).toBe(1);
});
