import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { accountBalances, createAccount, deleteMovement, payObligation, reverseTransaction, updateMovement } from "@/server/ledger";
import { cancelDebt, createDebt, debtDetail, payDebtOnAccount, prepayDebt } from "@/server/debts";

let t: Awaited<ReturnType<typeof startTestDb>>, seq = 0;
const date = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function setup(scheduled = false) {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: `correction-${seq++}@audit.invalid`, passwordHash: "disabled" });
  const account = await createAccount(t.db, workspace.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  const debt = await createDebt(t.db, workspace.id, { creditor: "Prueba", kind: "Personal", principal: "100", currency: "ARS", system: scheduled ? "NO_INTEREST" : "NONE", installments: scheduled ? 1 : 0, startDate: date, firstDue: date });
  return { ws: workspace.id, debt, accountId: account.id };
}
const payment = (s: Awaited<ReturnType<typeof setup>>) => t.db.transaction.findFirstOrThrow({ where: { workspaceId: s.ws, type: "DEBT_PAYMENT", reversalOfId: null }, orderBy: { createdAt: "desc" } });
const balance = async (s: Awaited<ReturnType<typeof setup>>) => (await accountBalances(t.db, s.ws)).get(s.accountId)!.toFixed(2);
const edit = (amount: string | null, notes: string | null = "Mi nota") => ({ description: "Pago corregido", categoryId: null, effectiveDate: date, economicPeriod: "2026-11", notes, amount });

it("anular un pago a cuenta devuelve saldo y capital sin perder su vínculo", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "75", date });
  const original = await payment(s);
  await reverseTransaction(t.db, s.ws, original.id);
  expect(await balance(s)).toBe("1000.00");
  expect((await debtDetail(t.db, s.ws, s.debt.id))!.remainingCapital.toFixed(2)).toBe("100.00");
});
it("borrar el pago final de una deuda sin cuotas vuelve a abrirla", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "100", date });
  await deleteMovement(t.db, s.ws, (await payment(s)).id);
  const detail = (await debtDetail(t.db, s.ws, s.debt.id))!;
  expect(detail.debt.status).toBe("ACTIVE"); expect(detail.remainingCapital.toFixed(2)).toBe("100.00");
  expect(await balance(s)).toBe("1000.00");
});
it("editar el pago final actualiza estado y capital de una deuda sin cuotas", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "100", date });
  await updateMovement(t.db, s.ws, (await payment(s)).id, edit("40"));
  const detail = (await debtDetail(t.db, s.ws, s.debt.id))!;
  expect(detail.debt.status).toBe("ACTIVE"); expect(detail.remainingCapital.toFixed(2)).toBe("60.00");
  expect(await balance(s)).toBe("960.00");
});
it("editar texto de un pago no elimina la referencia interna a la deuda", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "25", date });
  const p = await payment(s);
  await updateMovement(t.db, s.ws, p.id, edit(null));
  expect((await t.db.transaction.findUniqueOrThrow({ where: { id: p.id } })).notes).toBe(`debt:${s.debt.id}`);
  expect((await debtDetail(t.db, s.ws, s.debt.id))!.remainingCapital.toFixed(2)).toBe("75.00");
});
it.each(["reverse", "edit"])("corregir la última cuota (%s) reactiva la deuda", async mode => {
  const s = await setup(true), detail = (await debtDetail(t.db, s.ws, s.debt.id))!;
  const p = await payObligation(t.db, s.ws, { obligationId: detail.open[0].obligationId!, accountId: s.accountId, amount: "100", date });
  if (mode === "reverse") await reverseTransaction(t.db, s.ws, p.transactionId);
  else await updateMovement(t.db, s.ws, p.transactionId, edit("40"));
  const after = (await debtDetail(t.db, s.ws, s.debt.id))!;
  expect(after.debt.status).toBe("ACTIVE"); expect(after.remainingCapital.toFixed(2)).toBe(mode === "reverse" ? "100.00" : "60.00");
});
it("no permite editar un pago a cuenta por encima del capital total", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "25", date });
  const first = await payment(s);
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "25", date });
  await expect(updateMovement(t.db, s.ws, first.id, edit("90"))).rejects.toThrow(/capital|pendiente/);
  expect(await balance(s)).toBe("950.00");
});
it.each(["delete", "reverse", "edit"])("un anticipo que rearmó cuotas no se altera aisladamente desde Movimientos (%s)", async mode => {
  const s = await setup(true);
  await prepayDebt(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "25", date, mode: "cuota" });
  const p = await payment(s);
  const action = mode === "delete" ? deleteMovement(t.db, s.ws, p.id) : mode === "reverse" ? reverseTransaction(t.db, s.ws, p.id) : updateMovement(t.db, s.ws, p.id, edit("10"));
  await expect(action).rejects.toThrow(/cronograma|Deudas/);
  expect(await balance(s)).toBe("975.00");
  expect((await debtDetail(t.db, s.ws, s.debt.id))!.remainingCapital.toFixed(2)).toBe("75.00");
});
it("una cancelación total no se edita como si fuera un gasto común", async () => {
  const s = await setup();
  await cancelDebt(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "100", date });
  await expect(updateMovement(t.db, s.ws, (await payment(s)).id, edit("10"))).rejects.toThrow(/cancelación|Deudas/);
  expect(await balance(s)).toBe("900.00");
});
it("anular el pago final de una deuda sin cuotas la reactiva", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "100", date });
  await reverseTransaction(t.db, s.ws, (await payment(s)).id);
  const detail = (await debtDetail(t.db, s.ws, s.debt.id))!;
  expect(detail.debt.status).toBe("ACTIVE"); expect(detail.remainingCapital.toFixed(2)).toBe("100.00");
  expect(await balance(s)).toBe("1000.00");
});
it("una reversa histórica sin notas no hace contar de nuevo el pago original", async () => {
  const s = await setup();
  await payDebtOnAccount(t.db, s.ws, { ...s, debtId: s.debt.id, amount: "25", date });
  const p = await payment(s);
  await reverseTransaction(t.db, s.ws, p.id);
  await t.db.transaction.updateMany({ where: { reversalOfId: p.id }, data: { notes: null } });
  expect((await debtDetail(t.db, s.ws, s.debt.id))!.remainingCapital.toFixed(2)).toBe("100.00");
});
