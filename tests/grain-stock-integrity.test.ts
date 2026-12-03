import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createAccount, accountBalances } from "@/server/ledger";
import { createGrainSale, updateGrainSale, deleteGrainSale, setGrainStock } from "@/server/grain";
let t: Awaited<ReturnType<typeof startTestDb>>;
const date = new Date("2026-12-01");
beforeAll(async () => { t = await startTestDb(); });
afterAll(async () => { await t.stop(); });
async function fixture(track = true) {
  const w = await t.db.workspace.create({ data: { name: "Stock ficticio" } });
  const account = await createAccount(t.db, w.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  if (track) await setGrainStock(t.db, w.id, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  const input = { grain: "Soja", tonnes: "4", pricePerTonne: "100", priceCurrency: "ARS", taxPct: "0", saleDate: date, collectDate: date, accountId: account.id, collected: true, replacePlanned: false };
  return { ws: w.id, accountId: account.id, input };
}
const stock = async (ws: string) => (await t.db.grainStock.findFirstOrThrow({ where: { workspaceId: ws } })).tonnes.toFixed(3);
const balance = async (s: { ws: string; accountId: string }) => (await accountBalances(t.db, s.ws)).get(s.accountId)!.toFixed(2);
it.each([true, false])("rejects a sale exceeding tracked stock without leaving money, receivables or a receipt (collected=%s)", async collected => {
  const s = await fixture();
  await expect(createGrainSale(t.db, s.ws, { ...s.input, tonnes: "12", collected, operationKey: randomUUID() })).rejects.toThrow(/stock registrado/);
  expect(await stock(s.ws)).toBe("10.000");
  expect(await balance(s)).toBe("1000.00");
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: s.ws } })).toBe(0);
  expect(await t.db.operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("rejects an oversized edit atomically, preserving the original sale and collection", async () => {
  const s = await fixture(), sale = await createGrainSale(t.db, s.ws, s.input);
  await expect(updateGrainSale(t.db, s.ws, sale.id, { ...s.input, tonnes: "12" })).rejects.toThrow(/stock registrado/);
  expect(await stock(s.ws)).toBe("6.000");
  expect(await balance(s)).toBe("1400.00");
  expect((await t.db.grainSale.findUniqueOrThrow({ where: { id: sale.id } })).tonnes.toFixed(3)).toBe("4.000");
});
it("selling the exact stock and undoing it restores the original stock and balance", async () => {
  const s = await fixture(), sale = await createGrainSale(t.db, s.ws, { ...s.input, tonnes: "10" });
  expect(await stock(s.ws)).toBe("0.000");
  await deleteGrainSale(t.db, s.ws, sale.id);
  expect(await stock(s.ws)).toBe("10.000");
  expect(await balance(s)).toBe("1000.00");
});
it("an invalid change of grain rolls back the stock returned to the original grain", async () => {
  const s = await fixture(), sale = await createGrainSale(t.db, s.ws, s.input);
  await setGrainStock(t.db, s.ws, { grain: "Maíz", tonnes: "2", pricePerTonne: "100", currency: "ARS" });
  await expect(updateGrainSale(t.db, s.ws, sale.id, { ...s.input, grain: "Maíz", tonnes: "3" })).rejects.toThrow(/stock registrado/);
  const rows = await t.db.grainStock.findMany({ where: { workspaceId: s.ws } });
  expect(rows.find(row => row.grain === "Soja")!.tonnes.toFixed(3)).toBe("6.000");
  expect(rows.find(row => row.grain === "Maíz")!.tonnes.toFixed(3)).toBe("2.000");
  expect((await t.db.grainSale.findUniqueOrThrow({ where: { id: sale.id } })).grain).toBe("Soja");
  expect(await balance(s)).toBe("1400.00");
});
it("keeps stock tracking optional for sales and their reversals", async () => {
  const s = await fixture(false), sale = await createGrainSale(t.db, s.ws, { ...s.input, tonnes: "12" });
  expect(await balance(s)).toBe("2200.00");
  await deleteGrainSale(t.db, s.ws, sale.id);
  expect(await balance(s)).toBe("1000.00");
  expect(await t.db.grainStock.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("rejects tonnage that would be rounded while its sale still creates income", async () => {
  const s = await fixture();
  await expect(createGrainSale(t.db, s.ws, { ...s.input, tonnes: "0.0004", pricePerTonne: "1000" })).rejects.toThrow(/tres decimales/);
  await expect(setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "0.0004", pricePerTonne: "1000", currency: "ARS" })).rejects.toThrow(/tres decimales/);
  expect(await balance(s)).toBe("1000.00");
  expect(await stock(s.ws)).toBe("10.000");
});
it("accepts one kilogram (0.01 quintals) without rounding the quantity or money", async () => {
  const s = await fixture();
  await createGrainSale(t.db, s.ws, { ...s.input, tonnes: "0.001", pricePerTonne: "1000" });
  expect(await stock(s.ws)).toBe("9.999");
  expect(await balance(s)).toBe("1001.00");
});
it.each([
  { pricePerTonne: "100.125" },
  { taxPct: "0.1234" },
  { priceCurrency: "USD", fxRate: "1.1234567" },
])("does not calculate a collection from inputs that cannot be stored exactly: %j", async values => {
  const s = await fixture();
  await expect(createGrainSale(t.db, s.ws, { ...s.input, ...values })).rejects.toThrow(/precisión/);
  expect(await balance(s)).toBe("1000.00");
  expect(await stock(s.ws)).toBe("10.000");
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
});
