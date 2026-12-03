import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { createAccount, recordMovement, adjustBalance, recordTransfer } from "@/server/ledger";
import { budgetFor, budgetDetail, copyBudget, saveBudget } from "@/server/planning";
import { createRule } from "@/server/recurring";

let t: Awaited<ReturnType<typeof startTestDb>>;
let seq = 0;
const today = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function fixture() {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: `integrity-${seq++}@audit.invalid`, passwordHash: "disabled" });
  const account = await createAccount(t.db, workspace.id, { name: "Banco", currency: "ARS", type: "SAVINGS", initialBalance: "1000", initialDate: today });
  const category = await t.db.category.findFirstOrThrow({ where: { workspaceId: workspace.id, kind: "EXPENSE", parentId: null } });
  return { ws: workspace.id, account, category };
}
it("mantiene moneda y gastos históricos al cambiar la moneda principal", async () => {
  const s = await fixture();
  await saveBudget(t.db, s.ws, "2026-11", "ARS", [{ categoryId: s.category.id, limit: "500", projectRemaining: true }]);
  await recordMovement(t.db, s.ws, { kind: "EXPENSE", status: "PAID", accountId: s.account.id, categoryId: s.category.id, amount: "100", description: "Compra", effectiveDate: today });
  await t.db.workspace.update({ where: { id: s.ws }, data: { baseCurrency: "USD" } });
  const b = await budgetFor(t.db, s.ws, "2026-11", "USD", today);
  expect(b.currency).toBe("ARS");
  expect(b.totals.spent.toString()).toBe("100");
  const detail = await budgetDetail(t.db, s.ws, "2026-11", "USD", s.category.id, "gastos", 1, today);
  expect(detail?.currency).toBe("ARS");
  expect(detail?.count).toBe(1);
  await copyBudget(t.db, s.ws, "2026-11", "2026-12", "USD");
  expect((await t.db.budget.findUniqueOrThrow({ where: { workspaceId_period: { workspaceId: s.ws, period: "2026-12" } } })).currency).toBe("ARS");
  await expect(saveBudget(t.db, s.ws, "2026-11", "USD", [{ categoryId: s.category.id, limit: "2" }])).rejects.toThrow(/moneda/);
  expect((await budgetFor(t.db, s.ws, "2026-11", "ARS", today)).totals.limit.toString()).toBe("500");
});
it("rechaza referencias ajenas, inexistentes e incompatibles sin crear recurrencias", async () => {
  const a = await fixture(), b = await fixture();
  const base = { direction: "PAYABLE" as const, description: "Servicio", amount: "10", currency: "ARS", frequency: "MONTHLY" as const, startDate: today };
  for (const accountId of [b.account.id, "missing-account"]) {
    await expect(createRule(t.db, a.ws, { ...base, accountId })).rejects.toThrow(/cuenta/);
  }
  await expect(createRule(t.db, a.ws, { ...base, accountId: a.account.id, currency: "USD" })).rejects.toThrow(/moneda/);
  const income = await t.db.category.findFirstOrThrow({ where: { workspaceId: a.ws, kind: "INCOME" } });
  await expect(createRule(t.db, a.ws, { ...base, categoryId: income.id })).rejects.toThrow(/categoría/);
  expect(await t.db.recurringRule.count({ where: { workspaceId: a.ws } })).toBe(0);
  await createRule(t.db, a.ws, { ...base, accountId: a.account.id, categoryId: a.category.id });
  expect(await t.db.recurringRule.count({ where: { workspaceId: a.ws } })).toBe(1);
});
it("no guarda como cero ni redondea silenciosamente saldos y operaciones BTC", async () => {
  const s = await fixture();
  const base = { name: "Bitcoin", currency: "BTC", type: "SAVINGS" as const, initialDate: today };
  for (const initialBalance of ["0.001", "0.00000001", "1.001"]) {
    await expect(createAccount(t.db, s.ws, { ...base, initialBalance })).rejects.toThrow(/precisión/);
  }
  expect(await t.db.account.count({ where: { workspaceId: s.ws, currency: "BTC" } })).toBe(0);
  const btc = await createAccount(t.db, s.ws, { ...base, initialBalance: "1.25" });
  expect(btc.initialBalance.toString()).toBe("1.25");
  await expect(recordMovement(t.db, s.ws, { kind: "EXPENSE", description: "Fracción", amount: "0.015", accountId: btc.id, status: "PAID", effectiveDate: today })).rejects.toThrow(/precisión/);
  await expect(adjustBalance(t.db, s.ws, { accountId: btc.id, targetBalance: "1.001", date: today })).rejects.toThrow(/precisión/);
  await expect(recordTransfer(t.db, s.ws, { fromAccountId: s.account.id, toAccountId: btc.id, amount: "10", toAmount: "0.015", date: today })).rejects.toThrow(/precisión/);
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws } })).toBe(0);
});
