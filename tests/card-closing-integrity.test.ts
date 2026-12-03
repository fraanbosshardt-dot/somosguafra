import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createCard, cardPurchase, closeStatements } from "@/server/cards";
import { createAccount, payObligation, type Db } from "@/server/ledger";

let t: Awaited<ReturnType<typeof startTestDb>>;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function setup() {
  const ws = (await t.db.workspace.create({ data: { name: "Cierres ficticios" } })).id;
  const bank = await createAccount(t.db, ws, { name: "Banco demo", type: "SAVINGS", currency: "ARS", initialBalance: "100000", initialDate: d("2026-11-01") });
  const card = await createCard(t.db, ws, { name: "Tarjeta demo", issuer: "Demo", currency: "ARS", limit: "100000", closingDay: 25, dueDay: 5, payAccountId: bank.id, monthlyFee: "300", financeRate: "120", startDate: d("2026-11-01") });
  await t.db.creditCard.update({ where: { id: card.id }, data: { createdAt: d("2026-10-26") } });
  await cardPurchase(t.db, ws, { cardId: card.id, description: "Compra demo", amount: "10000", date: d("2026-11-10") });
  return { ws, bank, card };
}
function failStatement() {
  return t.db.$extends({ query: { cardStatement: { async create() { throw new Error("closing-fixture-failure"); } } } }) as unknown as Db;
}
it("un fallo de resumen no deja cargos fijos ni pendientes parciales", async () => {
  const { ws, card } = await setup();
  await expect(closeStatements(failStatement(), ws, d("2026-11-26"))).rejects.toThrow("closing-fixture-failure");
  expect(await t.db.transaction.count({ where: { workspaceId: ws, idempotencyKey: { startsWith: "cardfee:" } } })).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: ws, sourceType: "card" } })).toBe(0);
  await closeStatements(t.db, ws, d("2026-11-26"));
  const st = await t.db.cardStatement.findFirstOrThrow({ where: { cardId: card.id } });
  expect(st.totalAmount.toFixed(2)).toBe("10300.00");
});
it("fallar al trasladar un saldo conserva el resumen anterior y no registra intereses sueltos", async () => {
  const { ws, bank, card } = await setup();
  await closeStatements(t.db, ws, d("2026-11-26"));
  const prev = await t.db.cardStatement.findFirstOrThrow({ where: { cardId: card.id } });
  await payObligation(t.db, ws, { obligationId: prev.obligationId!, accountId: bank.id, amount: "4000", date: d("2026-12-01") });
  await expect(closeStatements(failStatement(), ws, d("2026-12-26"))).rejects.toThrow("closing-fixture-failure");
  expect((await t.db.obligation.findUniqueOrThrow({ where: { id: prev.obligationId! } })).status).toBe("PARTIAL");
  expect(await t.db.transaction.count({ where: { workspaceId: ws, idempotencyKey: { startsWith: "cardint:" } } })).toBe(0);
  expect(await t.db.transaction.count({ where: { workspaceId: ws, idempotencyKey: { startsWith: "cardfee:" } } })).toBe(1);
  await closeStatements(t.db, ws, d("2026-12-26"));
  const next = await t.db.cardStatement.findFirstOrThrow({ where: { cardId: card.id, closingDate: d("2026-12-25") } });
  expect(next.carriedAmount.toFixed(2)).toBe("6300.00");
  expect(next.totalAmount.toFixed(2)).toBe("7230.00");
});
it("dos cierres simultáneos y su reintento conservan un solo resumen, cargo y pendiente", async () => {
  const { ws, card } = await setup();
  await Promise.all([closeStatements(t.db, ws, d("2026-11-26")), closeStatements(t.db, ws, d("2026-11-26"))]);
  await closeStatements(t.db, ws, d("2026-11-26"));
  expect(await t.db.cardStatement.count({ where: { cardId: card.id } })).toBe(1);
  expect(await t.db.obligation.count({ where: { workspaceId: ws, sourceType: "card" } })).toBe(1);
  expect(await t.db.transaction.count({ where: { workspaceId: ws, idempotencyKey: { startsWith: "cardfee:" } } })).toBe(1);
});
it("dos cierres que trasladan el mismo saldo parcial no vuelven a sumar capital ni intereses", async () => {
  const { ws, bank, card } = await setup();
  await closeStatements(t.db, ws, d("2026-11-26"));
  const prev = await t.db.cardStatement.findFirstOrThrow({ where: { cardId: card.id } });
  await payObligation(t.db, ws, { obligationId: prev.obligationId!, accountId: bank.id, amount: "4000", date: d("2026-12-01") });
  await Promise.all([closeStatements(t.db, ws, d("2026-12-26")), closeStatements(t.db, ws, d("2026-12-26"))]);
  await closeStatements(t.db, ws, d("2026-12-26"));
  const next = await t.db.cardStatement.findMany({ where: { cardId: card.id, closingDate: d("2026-12-25") } });
  expect(next).toHaveLength(1);
  expect(next[0].totalAmount.toFixed(2)).toBe("7230.00");
  expect(next[0].carriedAmount.toFixed(2)).toBe("6300.00");
  expect(await t.db.transaction.count({ where: { workspaceId: ws, idempotencyKey: { startsWith: "cardint:" } } })).toBe(1);
  expect((await t.db.obligation.findUniqueOrThrow({ where: { id: prev.obligationId! } })).status).toBe("CANCELLED");
});
