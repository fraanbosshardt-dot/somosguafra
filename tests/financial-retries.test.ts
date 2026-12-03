import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { accountBalances, createAccount, type Db } from "@/server/ledger";
import { cancelDebt, createDebt, payDebtOnAccount, prepayDebt } from "@/server/debts";
import { createGrainSale, deleteGrainSale, setGrainStock } from "@/server/grain";

let t: Awaited<ReturnType<typeof startTestDb>>, seq = 0;
const date = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function setup(scheduled = false) {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: `retry-${seq++}@audit.invalid`, passwordHash: "disabled" });
  const account = await createAccount(t.db, workspace.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  const debt = await createDebt(t.db, workspace.id, { creditor: "Prueba", kind: "Personal", principal: "100", currency: "ARS", system: scheduled ? "NO_INTEREST" : "NONE", installments: scheduled ? 2 : 0, startDate: date, firstDue: date });
  return { ws: workspace.id, input: { debtId: debt.id, accountId: account.id, amount: "25", date, operationKey: randomUUID() } };
}
const balance = async (ws: string, accountId: string) => (await accountBalances(t.db, ws)).get(accountId)!.toFixed(2);
it("reenviar un pago confirmado conserva un solo egreso", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, s.input);
  await payDebtOnAccount(t.db, s.ws, { ...s.input, amount: "25.00" });
  expect(await balance(s.ws, s.input.accountId)).toBe("975.00");
});
it("dos reintentos simultáneos reconocen el mismo pago y ambos responden sin duplicarlo", async () => {
  const s = await setup(), input = { ...s.input, amount: "75" };
  await Promise.all([payDebtOnAccount(t.db, s.ws, input), payDebtOnAccount(t.db, s.ws, input)]);
  expect(await balance(s.ws, s.input.accountId)).toBe("925.00");
});
it("no permite reutilizar una clave con otro importe ni otra operación", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, s.input);
  await expect(payDebtOnAccount(t.db, s.ws, { ...s.input, amount: "30" })).rejects.toThrow(/otra operación|cambiaron|coinciden/);
  await expect(cancelDebt(t.db, s.ws, s.input)).rejects.toThrow(/otra operación|cambiaron|coinciden/);
  expect(await balance(s.ws, s.input.accountId)).toBe("975.00");
});
it("dos pagos intencionales iguales con claves diferentes sí se registran", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, s.input);
  await payDebtOnAccount(t.db, s.ws, { ...s.input, operationKey: randomUUID() });
  expect(await balance(s.ws, s.input.accountId)).toBe("950.00");
});
it("un fallo revierte también el comprobante y permite reintentar", async () => {
  const s = await setup(), input = { ...s.input, amount: "100" };
  const fail = t.db.$extends({ query: { debt: { async update() { throw new Error("failure-fixture"); } } } }) as unknown as Db;
  await expect(payDebtOnAccount(fail, s.ws, input)).rejects.toThrow("failure-fixture");
  expect(await balance(s.ws, input.accountId)).toBe("1000.00");
  await payDebtOnAccount(t.db, s.ws, input);
  await payDebtOnAccount(t.db, s.ws, input);
  expect(await balance(s.ws, input.accountId)).toBe("900.00");
});
it("un anticipo repetido devuelve el resultado original sin rearmar otra vez las cuotas", async () => {
  const s = await setup(true), input = { ...s.input, mode: "cuota" as const };
  const first = await prepayDebt(t.db, s.ws, input);
  const second = await prepayDebt(t.db, s.ws, input);
  expect(second.saved.toFixed(2)).toBe(first.saved.toFixed(2));
  expect(second.nextTotal.toFixed(2)).toBe(first.nextTotal.toFixed(2));
  expect(second.installments).toBe(first.installments);
  expect(await balance(s.ws, input.accountId)).toBe("975.00");
});
it("reintentar una cancelación ya completada no vuelve a pagar ni informa deuda inexistente", async () => {
  const s = await setup(), input = { ...s.input, amount: "100" };
  const first = await cancelDebt(t.db, s.ws, input), second = await cancelDebt(t.db, s.ws, input);
  expect(second.saved.toFixed(2)).toBe(first.saved.toFixed(2));
  expect(await balance(s.ws, input.accountId)).toBe("900.00");
});
it.each([false, true])("venta reenviada (cobrada=%s) conserva un solo cobro y una sola salida de stock", async collected => {
  const s = await setup();
  await setGrainStock(t.db, s.ws, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  const input = { grain: "Soja", tonnes: "1", pricePerTonne: "100", priceCurrency: "ARS", taxPct: "0", saleDate: date, collectDate: date, accountId: s.input.accountId, collected, replacePlanned: false, operationKey: randomUUID() };
  const first = await createGrainSale(t.db, s.ws, input), second = await createGrainSale(t.db, s.ws, input);
  expect(second.id).toBe(first.id);
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(1);
  expect(await t.db.obligation.count({ where: { workspaceId: s.ws, sourceType: "grain" } })).toBe(1);
  expect((await t.db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("9.000");
  await deleteGrainSale(t.db, s.ws, first.id);
  await expect(createGrainSale(t.db, s.ws, input)).rejects.toThrow(/elimin|registr/);
  expect(await t.db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(0);
});
it("una misma clave pertenece a un espacio y no bloquea otro", async () => {
  const a = await setup(), b = await setup();
  await payDebtOnAccount(t.db, a.ws, a.input);
  await payDebtOnAccount(t.db, b.ws, { ...b.input, operationKey: a.input.operationKey });
  expect(await balance(a.ws, a.input.accountId)).toBe("975.00");
  expect(await balance(b.ws, b.input.accountId)).toBe("975.00");
});
it("si falla guardar el comprobante, tampoco se confirma el pago", async () => {
  const s = await setup();
  const fail = t.db.$extends({ query: { operationReceipt: { async create() { throw new Error("receipt-failure-fixture"); } } } }) as unknown as Db;
  await expect(payDebtOnAccount(fail, s.ws, s.input)).rejects.toThrow("receipt-failure-fixture");
  expect(await balance(s.ws, s.input.accountId)).toBe("1000.00");
  expect(await t.db.operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(0);
  await payDebtOnAccount(t.db, s.ws, s.input);
  expect(await balance(s.ws, s.input.accountId)).toBe("975.00");
});
it("rechaza identificadores inválidos y elimina los comprobantes al eliminar el espacio", async () => {
  const s = await setup();
  await expect(payDebtOnAccount(t.db, s.ws, { ...s.input, operationKey: "" })).rejects.toThrow(/Actualizá/);
  expect(await balance(s.ws, s.input.accountId)).toBe("1000.00");
  await payDebtOnAccount(t.db, s.ws, s.input);
  expect(await t.db.operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(1);
  await t.db.workspace.delete({ where: { id: s.ws } });
  expect(await t.db.operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(0);
});
