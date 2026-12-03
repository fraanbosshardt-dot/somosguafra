import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { createAccount, accountBalances, type Db } from "@/server/ledger";
import { createDebt, payDebtOnAccount, cancelDebt, debtDetail, prepayDebt } from "@/server/debts";
import { createGrainSale, updateGrainSale, deleteGrainSale, setGrainStock, setupMonthlyGrain } from "@/server/grain";

let t: Awaited<ReturnType<typeof startTestDb>>, seq = 0;
const date = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function setup() {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: `atomic-${seq++}@audit.invalid`, passwordHash: "disabled" });
  const account = await createAccount(t.db, workspace.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  return { ws: workspace.id, accountId: account.id };
}
const debtInput = { creditor: "Prueba", kind: "Personal", principal: "100", currency: "ARS", system: "NONE" as const, installments: 0, startDate: date, firstDue: date };
const saleInput = (accountId: string) => ({ grain: "Soja", tonnes: "1", pricePerTonne: "100", priceCurrency: "ARS", taxPct: "0", saleDate: date, collectDate: date, accountId, collected: true, replacePlanned: false });
const failingStock = () => t.db.$extends({ query: { grainStock: { async update() { throw new Error("stock-failure-fixture"); } } } }) as unknown as Db;
const balance = async (ws: string, accountId: string) => (await accountBalances(t.db, ws)).get(accountId)!.toFixed(2);

it("dos pagos a cuenta no pueden superar el capital restante", async () => {
  const s = await setup(), debt = await createDebt(t.db, s.ws, debtInput);
  const results = await Promise.allSettled([1, 2].map(() => payDebtOnAccount(t.db, s.ws, { ...s, debtId: debt.id, amount: "75", date })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await debtDetail(t.db, s.ws, debt.id))!.remainingCapital.toFixed(2)).toBe("25.00");
  expect(await balance(s.ws, s.accountId)).toBe("925.00");
});
it("dos cancelaciones simultáneas registran un solo pago", async () => {
  const s = await setup(), debt = await createDebt(t.db, s.ws, debtInput);
  const results = await Promise.allSettled([1, 2].map(() => cancelDebt(t.db, s.ws, { ...s, debtId: debt.id, amount: "100", date })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await balance(s.ws, s.accountId)).toBe("900.00");
});
it("si falla el cierre de una deuda, se revierte también su pago", async () => {
  const s = await setup(), debt = await createDebt(t.db, s.ws, debtInput);
  const fail = t.db.$extends({ query: { debt: { async update() { throw new Error("debt-failure-fixture"); } } } }) as unknown as Db;
  await expect(payDebtOnAccount(fail, s.ws, { ...s, debtId: debt.id, amount: "100", date })).rejects.toThrow("debt-failure-fixture");
  expect(await balance(s.ws, s.accountId)).toBe("1000.00");
  expect((await debtDetail(t.db, s.ws, debt.id))!.remainingCapital.toFixed(2)).toBe("100.00");
});
it("un error de stock al crear venta no deja ingreso, cobro ni venta parcial", async () => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  await expect(createGrainSale(failingStock(), s.ws, saleInput(s.accountId))).rejects.toThrow("stock-failure-fixture");
  expect(await balance(s.ws, s.accountId)).toBe("1000.00");
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("un error de stock al editar conserva venta, cobro y saldo originales", async () => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  const sale = await createGrainSale(t.db, s.ws, saleInput(s.accountId));
  await expect(updateGrainSale(failingStock(), s.ws, sale.id, { ...saleInput(s.accountId), tonnes: "2" })).rejects.toThrow("stock-failure-fixture");
  expect(await balance(s.ws, s.accountId)).toBe("1100.00");
  expect((await t.db.grainSale.findUniqueOrThrow({ where: { id: sale.id } })).tonnes.toFixed(3)).toBe("1.000");
});
it("un error de stock al borrar no elimina la venta ni revierte el ingreso", async () => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  const sale = await createGrainSale(t.db, s.ws, saleInput(s.accountId));
  await expect(deleteGrainSale(failingStock(), s.ws, sale.id)).rejects.toThrow("stock-failure-fixture");
  expect(await balance(s.ws, s.accountId)).toBe("1100.00");
  expect(await t.db.grainSale.count({ where: { id: sale.id } })).toBe(1);
});
it("un fallo al reemplazar la estimación revierte también stock, venta e ingreso", async () => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  await setupMonthlyGrain(t.db, s.ws, { day: 1, amount: "100", accountId: s.accountId, today: date });
  const fail = t.db.$extends({ query: { obligation: { async update({ args, query }) {
    if (args.data.status === "CANCELLED") throw new Error("estimate-failure-fixture");
    return query(args);
  } } } }) as unknown as Db;
  await expect(createGrainSale(fail, s.ws, { ...saleInput(s.accountId), replacePlanned: true })).rejects.toThrow("estimate-failure-fixture");
  expect(await balance(s.ws, s.accountId)).toBe("1000.00");
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect((await t.db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("10.000");
});
it("dos anticipos simultáneos se validan contra el capital actualizado", async () => {
  const s = await setup(), debt = await createDebt(t.db, s.ws, { ...debtInput, system: "NO_INTEREST", installments: 2 });
  const results = await Promise.allSettled([1, 2].map(() => prepayDebt(t.db, s.ws, { ...s, debtId: debt.id, amount: "60", date, mode: "cuota" })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await debtDetail(t.db, s.ws, debt.id))!.remainingCapital.toFixed(2)).toBe("40.00");
  expect(await balance(s.ws, s.accountId)).toBe("940.00");
});
it("borrar dos veces una venta simultáneamente no duplica reversa ni devolución de stock", async () => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  const sale = await createGrainSale(t.db, s.ws, saleInput(s.accountId));
  const results = await Promise.allSettled([1, 2].map(() => deleteGrainSale(t.db, s.ws, sale.id)));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await balance(s.ws, s.accountId)).toBe("1000.00");
  expect((await t.db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("10.000");
  expect(await t.db.transaction.count({ where: { workspaceId: s.ws, reversalOfId: { not: null } } })).toBe(1);
});
