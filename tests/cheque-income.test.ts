import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { accountBalances, cancelObligation, createAccount, deleteMovement, deleteObligation, monthSummary, openObligations, payObligation, recordMovement, reverseTransaction, updateMovement, updateObligation } from "@/server/ledger";
import { chequeAmounts, formatChequeRate, parseChequeRate } from "@/lib/cheque";
import { currentSpendable } from "@/server/spendable";

let t: Awaited<ReturnType<typeof startTestDb>>, sequence = 0;
const date = new Date("2026-12-14T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function fixture() {
  const user = await t.db.user.create({ data: { email: `cheque${++sequence}@audit.invalid`, name: "Prueba", passwordHash: "fixture" } });
  const ws = (await createWorkspaceForUser(t.db, user.id)).id;
  const account = await createAccount(t.db, ws, { name: "Banco", type: "CHECKING", currency: "ARS", initialBalance: "0", initialDate: date });
  const input = { kind: "INCOME" as const, receiptMethod: "CHEQUE" as const, description: "Cheque de prueba", amount: "100000", accountId: account.id, status: "PAID" as const, effectiveDate: date };
  const balance = async () => (await accountBalances(t.db, ws)).get(account.id)!.toString();
  return { ws, account, input, balance };
}

it("calcula bruto, impuesto y neto con decimales exactos y rechaza porcentajes inválidos", () => {
  const v = chequeAmounts("100000");
  expect([v.gross.toString(), v.tax.toString(), v.net.toString()]).toEqual(["100000", "1200", "98800"]);
  expect(chequeAmounts("7499", "1.2").tax.toFixed(2)).toBe("89.99");
  expect(chequeAmounts("7499", "1.2").net.toFixed(2)).toBe("7409.01");
  expect(chequeAmounts("100", "0").net.toString()).toBe("100");
  expect(formatChequeRate("1.2")).toBe("1,20");
  for (const text of ["1.234", "1,234"]) {
    expect(parseChequeRate(text)?.toString()).toBe("1.234");
    expect(chequeAmounts("100000", parseChequeRate(text)!).net.toString()).toBe("98766");
  }
  expect(parseChequeRate("1.234,56")).toBeNull();
  for (const rate of ["-1", "100", "101", "0.0001", "NaN", "Infinity"]) expect(() => chequeAmounts("100", rate)).toThrow();
  for (const gross of ["0", "-1", "1.001", "NaN", "Infinity"]) expect(() => chequeAmounts(gross)).toThrow();
});

it("la acreditación guarda dos asientos, informes brutos correctos y solo el neto en la cuenta", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, f.input);
  const rows = await t.db.transaction.findMany({ where: { workspaceId: f.ws }, orderBy: { type: "asc" }, include: { category: true } });
  expect(rows).toHaveLength(2);
  expect(rows.find(x => x.type === "INCOME")?.amount.toString()).toBe("100000");
  expect(rows.find(x => x.type === "EXPENSE")?.amount.toString()).toBe("1200");
  expect(rows.find(x => x.type === "EXPENSE")?.category?.name).toBe("Impuestos");
  expect(rows.every(x => x.obligationId === r.obligationId && x.accountId === f.account.id)).toBe(true);
  expect(await f.balance()).toBe("98800");
  const report = await monthSummary(t.db, f.ws, "2026-12", "ARS", date);
  expect(report.income.toString()).toBe("100000"); expect(report.expense.toString()).toBe("1200");
  expect(report.pendingIn.toString()).toBe("0");
});

it("pendiente muestra el neto, no cambia el saldo y permite revisar el impuesto antes de acreditar", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, { ...f.input, status: "PENDING", effectiveDate: undefined, dueDate: new Date("2026-12-20") });
  expect(await f.balance()).toBe("0");
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(0);
  const open = await openObligations(t.db, f.ws, date);
  expect(open[0].remaining.toString()).toBe("98800");
  expect(currentSpendable(0, open, "ARS", date).left.toString()).toBe("0");
  await updateObligation(t.db, f.ws, r.obligationId!, { description: "Cheque revisado", amount: "100000", chequeTaxRate: "0.6", dueDate: date, categoryId: null, notes: null });
  expect((await openObligations(t.db, f.ws, date))[0].remaining.toString()).toBe("99400");
  await payObligation(t.db, f.ws, { obligationId: r.obligationId!, accountId: f.account.id, amount: "99400", date, chequeGrossAmount: "100000", chequeTaxRate: "0.8" });
  expect(await f.balance()).toBe("99200");
  expect(await openObligations(t.db, f.ws, date)).toHaveLength(0);
  await expect(payObligation(t.db, f.ws, { obligationId: r.obligationId!, accountId: f.account.id, amount: "99200", date })).rejects.toThrow(/cerrado/);
  await expect(updateObligation(t.db, f.ws, r.obligationId!, { description: "Tarde", amount: "200000", dueDate: date, categoryId: null, notes: null })).rejects.toThrow();
});

it("los reintentos concurrentes no duplican bruto ni impuesto", async () => {
  const f = await fixture();
  const results = await Promise.all([1, 2, 3].map(() => recordMovement(t.db, f.ws, { ...f.input, idempotencyKey: "same-cheque" })));
  expect(new Set(results.map(x => x.transactionId)).size).toBe(1);
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(2);
  expect(await f.balance()).toBe("98800");
  const pending = await recordMovement(t.db, f.ws, { ...f.input, status: "PENDING", effectiveDate: undefined, dueDate: date, idempotencyKey: "pending-cheque" });
  const attempts = await Promise.allSettled([1, 2].map(() => payObligation(t.db, f.ws, { obligationId: pending.obligationId!, accountId: f.account.id, amount: "98800", date })));
  expect(attempts.filter(x => x.status === "fulfilled")).toHaveLength(1);
  expect(await f.balance()).toBe("197600");
});

it("corregir bruto, porcentaje, fecha y cuenta mantiene unidos el ingreso y el impuesto", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, f.input);
  const other = await createAccount(t.db, f.ws, { name: "Otra cuenta", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: date });
  await updateMovement(t.db, f.ws, r.transactionId!, { description: "Cheque corregido", amount: "200000", chequeTaxRate: "2", categoryId: null, effectiveDate: date, economicPeriod: "2026-12", notes: "Revisado", accountId: other.id });
  const rows = await t.db.transaction.findMany({ where: { workspaceId: f.ws } });
  expect(rows.map(x => x.amount.toString()).sort()).toEqual(["200000", "4000"]);
  expect(rows.every(x => x.accountId === other.id)).toBe(true);
  expect(await f.balance()).toBe("0");
  expect((await accountBalances(t.db, f.ws)).get(other.id)?.toString()).toBe("196000");
  expect((await t.db.obligation.findUniqueOrThrow({ where: { id: r.obligationId! } })).amount.toString()).toBe("196000");
  const tax = rows.find(x => x.type === "EXPENSE")!;
  await expect(updateMovement(t.db, f.ws, tax.id, { description: "Solo impuesto", amount: "1", categoryId: null, effectiveDate: date, economicPeriod: "2026-12", notes: null })).rejects.toThrow(/ingreso del cheque/);
  await deleteMovement(t.db, f.ws, tax.id);
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: f.ws } })).toBe(0);
});

it("impuesto desactivado no crea gasto ficticio y cambiar de cero a un porcentaje y volver conserva el saldo", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, { ...f.input, chequeTaxRate: "0" });
  expect(await f.balance()).toBe("100000");
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(1);
  const update = (rate: string) => updateMovement(t.db, f.ws, r.transactionId!, { description: "Cheque", amount: "100000", chequeTaxRate: rate, categoryId: null, effectiveDate: date, economicPeriod: "2026-12", notes: null });
  await update("1.2"); expect(await f.balance()).toBe("98800");
  await update("0"); expect(await f.balance()).toBe("100000");
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(1);
});

it("anular revierte las dos partes, reabre el neto pendiente y conserva la tasa del cobro anterior", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, f.input);
  await reverseTransaction(t.db, f.ws, r.transactionId!);
  expect(await f.balance()).toBe("0");
  const report = await monthSummary(t.db, f.ws, "2026-12", "ARS", date);
  expect(report.income.toString()).toBe("0"); expect(report.expense.toString()).toBe("0");
  expect(report.pendingIn.toString()).toBe("98800");
  await payObligation(t.db, f.ws, { obligationId: r.obligationId!, accountId: f.account.id, amount: "98800", chequeGrossAmount: "100000", chequeTaxRate: "0", date });
  expect(await f.balance()).toBe("100000");
  expect((await t.db.transaction.findUniqueOrThrow({ where: { id: r.transactionId! } })).chequeTaxRate?.toString()).toBe("1.2");
  await deleteMovement(t.db, f.ws, r.transactionId!);
  expect(await f.balance()).toBe("0");
});

it("rechaza cobros parciales, importes manipulados, cuentas ajenas e impuestos inválidos sin asientos huérfanos", async () => {
  const f = await fixture(), other = await fixture();
  for (const patch of [{ chequeTaxRate: "100" }, { chequeTaxRate: "-1" }, { chequeTaxRate: "0.0001" }, { amount: "1.001" }, { accountId: other.account.id }, { kind: "EXPENSE" as const }, { status: "PARTIAL" as const, paidAmount: "50", dueDate: date }, { paidAmount: "98800" }]) {
    await expect(recordMovement(t.db, f.ws, { ...f.input, ...patch })).rejects.toThrow();
  }
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: f.ws } })).toBe(0);
  const r = await recordMovement(t.db, f.ws, { ...f.input, status: "PENDING", effectiveDate: undefined, dueDate: date });
  await expect(payObligation(t.db, f.ws, { obligationId: r.obligationId!, accountId: f.account.id, amount: "100", date })).rejects.toThrow(/completo/);
  await expect(payObligation(t.db, other.ws, { obligationId: r.obligationId!, accountId: other.account.id, amount: "98800", date })).rejects.toThrow(/No encontramos/);
  await deleteObligation(t.db, f.ws, r.obligationId!);
  expect(await f.balance()).toBe("0");
});

it("un fallo posterior a crear la operación revierte ambas partes en la misma transacción", async () => {
  const f = await fixture();
  await expect(t.db.$transaction(async tx => { await recordMovement(tx, f.ws, f.input); throw new Error("fallo simulado"); })).rejects.toThrow(/simulado/);
  expect(await t.db.transaction.count({ where: { workspaceId: f.ws } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: f.ws } })).toBe(0);
});

it("cancelar a la vez que se acredita no deja un cheque cancelado con dinero acreditado", async () => {
  const f = await fixture();
  const r = await recordMovement(t.db, f.ws, { ...f.input, status: "PENDING", effectiveDate: undefined, dueDate: date });
  await Promise.allSettled([
    payObligation(t.db, f.ws, { obligationId: r.obligationId!, accountId: f.account.id, amount: "98800", date }),
    cancelObligation(t.db, f.ws, r.obligationId!),
  ]);
  const ob = await t.db.obligation.findUniqueOrThrow({ where: { id: r.obligationId! } });
  expect(["SETTLED", "CANCELLED"]).toContain(ob.status);
  expect(await f.balance()).toBe(ob.status === "SETTLED" ? "98800" : "0");
});
