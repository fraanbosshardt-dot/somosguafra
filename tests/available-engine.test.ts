// "Te queda" y el simulador: los casos que daban un número equivocado (auditoría del 27/12/2026).
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, dashboard, openObligations, recordMovement, recordTransfer, type Db } from "@/server/ledger";
import { cardPurchase, closeStatements, createCard } from "@/server/cards";
import { availableNow } from "@/server/spendable";
import { canAfford, forecast } from "@/server/forecast";
import { usualSpending } from "@/server/usual-spending";
import { insights } from "@/server/insights";
import { createRule, materialize } from "@/server/recurring";

let t: Awaited<ReturnType<typeof startTestDb>>, n = 0;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });

async function space(balance: string) {
  const u = await t.db.user.create({ data: { email: `engine${++n}@audit.invalid`, name: "Prueba", passwordHash: "x" } });
  const ws = (await createWorkspaceForUser(t.db, u.id)).id;
  const a = await createAccount(t.db, ws, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: balance, initialDate: d("2026-07-01") });
  return { ws, acc: a.id };
}
async function home(ws: string, today: Date) {
  const open = await openObligations(t.db, ws, today);
  const cash = (await dashboard(t.db as Db, ws, "ARS", today)).cash;
  return availableNow(t.db, ws, { cash, open, currency: "ARS", today });
}
const pending = (s: { ws: string; acc: string }, kind: "INCOME" | "EXPENSE", amount: string, due: string, certainty: "CONFIRMED" | "HYPOTHETICAL" | "PROBABLE" = "CONFIRMED") =>
  recordMovement(t.db, s.ws, { kind, description: `${kind} ${amount}`, amount, accountId: s.acc, status: "PENDING", dueDate: d(due), certainty });

it("un cobro chico o incierto no esconde los pagos que vencen antes del sueldo", async () => {
  const s = await space("500000"), today = d("2026-11-10");
  await pending(s, "EXPENSE", "400000", "2026-11-15");
  await pending(s, "INCOME", "1000000", "2026-12-01");
  expect((await home(s.ws, today)).left.toNumber()).toBe(100000);
  await pending(s, "INCOME", "5000", "2026-11-12", "HYPOTHETICAL");
  await pending(s, "INCOME", "5000", "2026-11-13");
  await pending(s, "INCOME", "900000", "2026-11-14", "PROBABLE");
  const r = await home(s.ws, today);
  expect(r.left.toNumber()).toBe(100000);
  expect(r.until).toEqual(d("2026-12-01"));
});

it("con dos cobros parecidos en el mes, cuenta hasta el primero; un cobro extra enorme no tapa el sueldo", async () => {
  const s = await space("100000"), today = d("2026-11-10");
  for (const day of [15, 30]) await createRule(t.db, s.ws, { direction: "RECEIVABLE", description: `Quincena ${day}`, amount: "300000", currency: "ARS", frequency: "MONTHLY", dayOfMonth: day, startDate: d(`2026-11-${day}`) });
  await materialize(t.db, s.ws, d("2026-12-25"));
  await pending(s, "INCOME", "9000000", "2026-12-20");
  expect((await home(s.ws, today)).until).toEqual(d("2026-11-15"));
});

it("la tarjeta sin cerrar que vence antes del cobro ya se descuenta, y no se cuenta dos veces al cerrar", async () => {
  const s = await space("500000");
  const c = await createCard(t.db, s.ws, { issuer: "B", name: "Visa", limit: "2000000", currency: "ARS", closingDay: 25, dueDay: 5, payAccountId: s.acc, startDate: d("2026-11-01") });
  await t.db.creditCard.update({ where: { id: c.id }, data: { createdAt: d("2026-11-01") } });
  await cardPurchase(t.db, s.ws, { cardId: c.id, description: "Super", amount: "450000", date: d("2026-11-10") });
  await pending(s, "INCOME", "1000000", "2026-12-10");
  const before = await home(s.ws, d("2026-11-20"));
  expect(before.left.toNumber()).toBe(50000);
  expect(before.estimated.toNumber()).toBe(450000);
  await closeStatements(t.db, s.ws, d("2026-11-26"));
  const after = await home(s.ws, d("2026-11-26"));
  expect(after.left.toNumber()).toBe(50000);
  expect(after.estimated.toNumber()).toBe(0);
});

it("un movimiento con fecha futura da el mismo saldo de hoy en Inicio y en Flujo, y se descuenta en los dos", async () => {
  const s = await space("500000"), today = d("2026-11-10");
  const usd = await createAccount(t.db, s.ws, { name: "Billetera", type: "WALLET", currency: "ARS", initialBalance: "0", initialDate: d("2026-07-01") });
  await recordMovement(t.db, s.ws, { kind: "EXPENSE", description: "Futuro", amount: "300000", accountId: s.acc, status: "PAID", effectiveDate: d("2026-11-15") });
  await recordTransfer(t.db, s.ws, { fromAccountId: s.acc, toAccountId: usd.id, amount: "50000", date: d("2026-11-16") });
  const r = await home(s.ws, today), f = await forecast(t.db, s.ws, { currency: "ARS", today, months: 2 });
  expect(r.cash.toNumber()).toBe(500000);
  expect(f.cashNow.toNumber()).toBe(500000);
  expect(r.left.toNumber()).toBe(200000);
  expect(f.rows[0].end.toNumber()).toBe(200000);
  expect(f.rows[0].start.toNumber()).toBe(500000);
});

it("el simulador pone la cuota después del sueldo que entra antes ese mismo mes", async () => {
  const s = await space("100000"), today = d("2026-11-10");
  await createRule(t.db, s.ws, { direction: "RECEIVABLE", description: "Sueldo", amount: "600000", currency: "ARS", frequency: "MONTHLY", startDate: d("2026-12-01") });
  await materialize(t.db, s.ws, d("2026-12-25"));
  const ask = (x: object) => canAfford(t.db, s.ws, { currency: "ARS", today, price: "900000", installments: 6, firstDue: d("2026-12-10"), ...x });
  const yes = await ask({});
  expect(yes.ok).toBe(true);
  expect(yes.worst.min.toNumber()).toBe(100000);
  // Si la cuota vence antes que el sueldo, sí queda corto.
  expect((await ask({ firstDue: d("2026-11-28") })).ok).toBe(false);
  // El anticipo sale hoy y baja las cuotas.
  const down = await ask({ downPayment: "90000" });
  expect(down.cuota.toNumber()).toBe(135000);
  expect(down.worst.min.toNumber()).toBe(10000);
  expect((await ask({ downPayment: "120000" })).ok).toBe(false);
});

it("el simulador cuenta el gasto habitual sin repetir lo programado ni dejarse llevar por un gasto raro", async () => {
  const s = await space("2000000"), today = d("2026-11-10");
  const spend = (amount: string, date: string, description = "Super") => recordMovement(t.db, s.ws, { kind: "EXPENSE", description, amount, accountId: s.acc, status: "PAID", effectiveDate: d(date) });
  await spend("580000", "2026-08-10"); await spend("580000", "2026-09-10"); await spend("580000", "2026-10-10");
  await spend("5000000", "2026-09-20", "Heladera rota");
  await spend("50000", "2026-10-12", "Luz"); await spend("100000", "2026-11-05");
  await createRule(t.db, s.ws, { direction: "PAYABLE", description: "luz", amount: "50000", currency: "ARS", frequency: "MONTHLY", startDate: d("2026-12-12") });
  await createRule(t.db, s.ws, { direction: "RECEIVABLE", description: "Sueldo", amount: "650000", currency: "ARS", frequency: "MONTHLY", startDate: d("2026-12-01") });
  await materialize(t.db, s.ws, d("2026-12-25"));
  const usual = (await usualSpending(t.db, s.ws, "ARS", today))!;
  expect([usual.monthly.toNumber(), usual.months, usual.spentNow.toNumber()]).toEqual([580000, 3, 100000]);
  const ask = (includeUsual: boolean) => canAfford(t.db, s.ws, { currency: "ARS", today, price: "3000000", installments: 6, firstDue: d("2026-12-10"), includeUsual });
  await t.db.account.update({ where: { id: s.acc }, data: { initialBalance: "9000000" } });
  expect((await ask(false)).ok).toBe(true);
  expect((await ask(true)).ok).toBe(false);
  // 650.000 − 50.000 de luz − 580.000 de gasto habitual
  const saving = (await insights(t.db, s.ws, "ARS", today)).find((x) => x.title === "Capacidad de ahorro")!;
  expect(saving.detail).toMatch(/quedarían \$\s20\.000 por mes, contando \$\s580\.000/);
});

it("sin gastos cargados no dice que está todo en orden", async () => {
  const s = await space("500000");
  const titles = (await insights(t.db, s.ws, "ARS", d("2026-11-10"))).map((x) => x.title);
  expect(titles).toContain("Falta cargar tus gastos");
  expect(titles).not.toContain("Todo en orden");
});
