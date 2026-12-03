import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { createAccount, recordMovement, recordTransfer, reverseTransaction, type Db } from "@/server/ledger";
import { createDebt, payDebtOnAccount } from "@/server/debts";
import { categoryReport } from "@/server/io";

let t: Awaited<ReturnType<typeof startTestDb>>, ws: string, bank: string, foreign: string, food: string;
const date = new Date("2026-11-12T00:00:00Z");
beforeAll(async () => {
  t = await startTestDb();
  const fixture = await createUserWithWorkspace(t.db, { name: "Fixture", email: "report-scale@audit.invalid", passwordHash: "disabled" });
  ws = fixture.workspace.id;
  const account = await createAccount(t.db, ws, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "10000", initialDate: date }); bank = account.id;
  const other = await createAccount(t.db, ws, { name: "Otra", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: date });
  const usd = await createAccount(t.db, ws, { name: "USD", type: "SAVINGS", currency: "USD", initialBalance: "0", initialDate: date });
  const category = await t.db.category.findFirstOrThrow({ where: { workspaceId: ws, name: "Alimentación", parentId: null } }); food = category.name;
  const child = await t.db.category.findFirstOrThrow({ where: { parentId: category.id } });
  await t.db.transaction.createMany({ data: Array.from({ length: 4000 }, (_, i) => ({ workspaceId: ws, accountId: bank, type: "EXPENSE", direction: "OUT", amount: "1.01", currency: "ARS", description: `Compra ${i}`, categoryId: child.id, effectiveDate: date, economicPeriod: "2026-11" })) });
  const original = await t.db.transaction.findFirstOrThrow({ where: { workspaceId: ws, type: "EXPENSE" } });
  await reverseTransaction(t.db, ws, original.id);
  const movement = (kind: "INCOME" | "EXPENSE", amount: string, accountId = bank, economicPeriod = "2026-11") => recordMovement(t.db, ws, { kind, amount, accountId, description: "Fixture", status: "PAID", effectiveDate: date, economicPeriod });
  await movement("INCOME", "1000");
  const reversedIncome = await movement("INCOME", "100"); await reverseTransaction(t.db, ws, reversedIncome.transactionId!);
  await movement("EXPENSE", "10"); await movement("EXPENSE", "500", other.id);
  await movement("EXPENSE", "999", usd.id); await movement("EXPENSE", "333", bank, "2026-12"); await movement("EXPENSE", "50", bank, "2026-10");
  await recordTransfer(t.db, ws, { fromAccountId: bank, toAccountId: other.id, amount: "123", date });
  const debt = await createDebt(t.db, ws, { creditor: "Fixture", kind: "Personal", principal: "100", currency: "ARS", system: "NONE", installments: 0, startDate: date, firstDue: date });
  await payDebtOnAccount(t.db, ws, { debtId: debt.id, accountId: bank, amount: "25", date });
  const outside = await createUserWithWorkspace(t.db, { name: "Fixture", email: "report-other@audit.invalid", passwordHash: "disabled" });
  const foreignAccount = await createAccount(t.db, outside.workspace.id, { name: "Ajena", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: date }); foreign = foreignAccount.id;
  await recordMovement(t.db, outside.workspace.id, { kind: "EXPENSE", amount: "777", accountId: foreign, description: "Ajeno", status: "PAID", effectiveDate: date });
}, 60_000);
afterAll(async () => { await t?.stop(); });

it("resume miles de movimientos sin cargar filas individuales y conserva anulaciones, categorías y deuda", async () => {
  let individualRows = 0, groupedRows = 0;
  const db = t.db.$extends({ query: { transaction: {
    async findMany({ args, query }) { const rows = await query(args); individualRows += rows.length; return rows; },
    async groupBy({ args, query }) { const rows = await query(args); groupedRows += rows.length; return rows; },
  } } }) as unknown as Db;
  const report = await categoryReport(db, ws, "ARS", "2026-11", 1, bank);
  expect(report.totals[0].income.toFixed(2)).toBe("1000.00");
  expect(report.totals[0].expense.toFixed(2)).toBe("4073.99");
  expect(report.rows.find(row => row.name === food)?.values[0].toFixed(2)).toBe("4038.99");
  expect(report.rows.find(row => row.name === "Deudas")?.values[0].toFixed(2)).toBe("25.00");
  expect(report.rows.find(row => row.name === "Sin categoría")?.values[0].toFixed(2)).toBe("10.00");
  expect(individualRows).toBe(0); expect(groupedRows).toBeGreaterThan(0); expect(groupedRows).toBeLessThan(20);
});
it("mantiene filtros por moneda/cuenta/espacio y el orden de los meses", async () => {
  const all = await categoryReport(t.db, ws, "ARS", "2026-11", 1);
  expect(all.totals[0].expense.toFixed(2)).toBe("4573.99");
  const usd = await categoryReport(t.db, ws, "USD", "2026-11", 1);
  expect(usd.totals[0].expense.toFixed(2)).toBe("999.00");
  const otherSpace = await categoryReport(t.db, ws, "ARS", "2026-11", 1, foreign);
  expect(otherSpace.totals[0].expense.isZero()).toBe(true);
  const months = await categoryReport(t.db, ws, "ARS", "2026-11", 2, bank);
  expect(months.periods).toEqual(["2026-10", "2026-11"]);
  expect(months.totals.map(row => row.expense.toFixed(2))).toEqual(["50.00", "4073.99"]);
});
