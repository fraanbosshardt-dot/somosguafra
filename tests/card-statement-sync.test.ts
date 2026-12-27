// Corregir, borrar o devolver una compra de un resumen ya cerrado cambia lo que hay que pagar (auditoría del 27/12/2026).
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, deleteMovement, openObligations, payObligation, updateMovement } from "@/server/ledger";
import { cardOverview, cardPurchase, cardRefund, closeStatements, createCard, loadStatement, projectedCardPayments } from "@/server/cards";

let t: Awaited<ReturnType<typeof startTestDb>>, n = 0;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });

async function card() {
  const u = await t.db.user.create({ data: { email: `sync${++n}@audit.invalid`, name: "Prueba", passwordHash: "x" } });
  const ws = (await createWorkspaceForUser(t.db, u.id)).id;
  const acc = (await createAccount(t.db, ws, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "900000", initialDate: d("2026-10-01") })).id;
  const c = await createCard(t.db, ws, { issuer: "B", name: "Visa", limit: "2000000", currency: "ARS", closingDay: 5, dueDay: 15, payAccountId: acc, startDate: d("2026-10-01") });
  await t.db.creditCard.update({ where: { id: c.id }, data: { createdAt: d("2026-10-20") } });
  const buy = (amount: string, date: string, installments = 1) => cardPurchase(t.db, ws, { cardId: c.id, description: `Compra ${amount}`, amount, date: d(date), installments });
  const refund = (amount: string, date: string) => cardRefund(t.db, ws, { cardId: c.id, description: "Devolución", amount, date: d(date) });
  const state = async (today: string) => {
    const [o] = await cardOverview(t.db, ws, d(today));
    const due = (await openObligations(t.db, ws, d(today))).map((x) => x.remaining.toNumber());
    return { due, debt: o.debt.toNumber() + 0, next: o.nextAmount.toNumber(), credit: o.nextCredit.toNumber() };
  };
  const pay = async (amount: string, date: string) => { const [o] = await openObligations(t.db, ws, d(date)); return payObligation(t.db, ws, { obligationId: o.id, accountId: acc, amount, date: d(date) }); };
  return { ws, id: c.id, buy, refund, state, pay, close: (x: string) => closeStatements(t.db, ws, d(x)) };
}

it.each(["borrar", "corregir", "devolver"])("%s una compra de un resumen cerrado baja lo que hay que pagar", async (how) => {
  const c = await card(), wrong = await c.buy("100000", "2026-11-01");
  await c.buy("20000", "2026-11-02"); await c.close("2026-11-06");
  expect((await c.state("2026-11-07")).due).toEqual([120000]);
  if (how === "borrar") await deleteMovement(t.db, c.ws, wrong.id);
  if (how === "corregir") await updateMovement(t.db, c.ws, wrong.id, { description: "Bien", categoryId: null, effectiveDate: d("2026-11-01"), economicPeriod: "2026-11", notes: null, amount: "10000" });
  if (how === "devolver") await c.refund("100000", "2026-11-03");
  const s = await c.state("2026-11-07"), expected = how === "corregir" ? 30000 : 20000;
  expect(s).toMatchObject({ due: [expected], debt: expected });
});

it("borrar la única compra deja el resumen sin nada que pagar", async () => {
  const c = await card(), p = await c.buy("100000", "2026-11-01");
  await c.close("2026-11-06"); await deleteMovement(t.db, c.ws, p.id);
  expect(await c.state("2026-11-07")).toMatchObject({ due: [], debt: 0, next: 0, credit: 0 });
});

it("si ya se pagó, lo que sobra queda a favor del próximo resumen, una sola vez", async () => {
  const c = await card(), p = await c.buy("100000", "2026-11-01");
  await c.buy("20000", "2026-11-02"); await c.close("2026-11-06"); await c.pay("120000", "2026-11-10");
  await deleteMovement(t.db, c.ws, p.id);
  expect(await c.state("2026-11-11")).toMatchObject({ due: [], credit: 100000 });
  await c.buy("130000", "2026-11-20");
  expect((await c.state("2026-11-21")).next).toBe(30000);
  expect((await projectedCardPayments(t.db, c.ws, d("2026-11-21"), d("2026-12-31"))).map((x) => x.amount.toNumber())).toEqual([30000]);
  await c.close("2026-12-06");
  expect(await c.state("2026-12-07")).toMatchObject({ due: [30000], debt: 30000 });
  await c.buy("5000", "2026-12-20"); await c.close("2027-01-06");
  expect((await c.state("2027-01-07")).due).toEqual([30000, 5000]);
});

it("una devolución mayor que las compras pasa al resumen siguiente, aunque uno del medio quede en cero", async () => {
  const c = await card();
  await c.refund("50000", "2026-11-03"); await c.close("2026-11-06");
  expect(await c.state("2026-11-07")).toMatchObject({ due: [], credit: 50000 });
  await c.buy("50000", "2026-11-10"); await c.close("2026-12-06"); // se usa justo
  expect(await c.state("2026-12-07")).toMatchObject({ due: [], debt: 0, credit: 0 });
  await c.buy("60000", "2026-12-10"); await c.close("2027-01-06");
  expect(await c.state("2027-01-07")).toMatchObject({ due: [60000], debt: 60000 });
});

it("si faltó pagar una parte y pasó al resumen siguiente, corregir el primero corrige el segundo", async () => {
  const c = await card(), p = await c.buy("100000", "2026-11-01");
  await c.buy("20000", "2026-11-02"); await c.close("2026-11-06"); await c.pay("30000", "2026-11-10");
  await c.buy("10000", "2026-11-20"); await c.close("2026-12-06");
  expect((await c.state("2026-12-07")).due).toEqual([100000]); // 90.000 que faltaban + 10.000
  await deleteMovement(t.db, c.ws, p.id);
  expect(await c.state("2026-12-07")).toMatchObject({ due: [], debt: 0 }); // pagó 30.000 y debía 30.000
});

it("borrar una compra en cuotas corrige todos los resúmenes ya cerrados", async () => {
  const c = await card(), p = await c.buy("60000", "2026-11-01", 6);
  await c.buy("1000", "2026-11-02"); await c.buy("2000", "2026-11-20"); await c.close("2026-12-06");
  expect((await c.state("2026-12-07")).due).toEqual([11000, 12000]);
  await deleteMovement(t.db, c.ws, p.id);
  expect(await c.state("2026-12-07")).toMatchObject({ due: [1000, 2000], debt: 3000 });
});

it("el total de un resumen cargado desde el banco no cambia y la deuda sigue siendo la misma", async () => {
  const c = await card(), p = await c.buy("100000", "2026-11-01");
  await loadStatement(t.db, c.ws, { cardId: c.id, closingDate: d("2026-11-05"), dueDate: d("2026-11-15"), total: "150000" });
  expect(await c.state("2026-11-07")).toMatchObject({ due: [150000], debt: 150000 });
  await deleteMovement(t.db, c.ws, p.id);
  expect(await c.state("2026-11-07")).toMatchObject({ due: [150000], debt: 150000 });
});
