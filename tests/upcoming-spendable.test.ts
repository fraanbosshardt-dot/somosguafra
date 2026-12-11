import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, dashboard, openObligations, payObligation, recordMovement, updateObligation } from "@/server/ledger";
import { currentSpendable } from "@/server/spendable";
import { reviewUpcoming } from "@/lib/upcoming-review";

let t: Awaited<ReturnType<typeof startTestDb>>;
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const today = day("2026-12-11");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });

it("reprogramar fechas, editar importes y confirmar pagos/cobros conserva el saldo real y recalcula el mismo disponible", async () => {
  const user = await t.db.user.create({ data: { email: "upcoming@audit.invalid", name: "Prueba", passwordHash: "fixture" } });
  const workspace = await createWorkspaceForUser(t.db, user.id);
  const ws = workspace.id;
  const account = await createAccount(t.db, ws, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: day("2026-12-01") });
  await createAccount(t.db, ws, { name: "Dólares", type: "SAVINGS", currency: "USD", initialBalance: "9000", initialDate: day("2026-12-01") });
  await createAccount(t.db, ws, { name: "Invertido", type: "INVESTMENT", currency: "ARS", initialBalance: "7000", initialDate: day("2026-12-01") });
  const payment = await recordMovement(t.db, ws, { kind: "EXPENSE", description: "Servicio vencido", amount: "100", accountId: account.id, status: "PENDING", dueDate: day("2026-12-05") });
  const income = await recordMovement(t.db, ws, { kind: "INCOME", description: "Cobro previsto", amount: "500", accountId: account.id, status: "PENDING", dueDate: day("2026-12-18") });
  const load = async () => {
    const request = openObligations(t.db, ws, today);
    const [data, open] = await Promise.all([dashboard(t.db, ws, "ARS", today, request), request]);
    return { ...currentSpendable(data.cash, open, "ARS", today), open };
  };
  const change = (id: string, date: string, description: string, amount = "100") => updateObligation(t.db, ws, id, { description, dueDate: day(date), amount, categoryId: null, notes: null });
  expect((await load()).left.toString()).toBe("900");
  const transactions = await t.db.transaction.count({ where: { workspaceId: ws } });

  await change(payment.obligationId!, "2026-12-15", "Servicio vencido");
  expect((await load()).left.toString()).toBe("900"); // sigue antes del cobro
  await change(payment.obligationId!, "2026-12-20", "Servicio vencido");
  const later = await load();
  expect(later.cash.toString()).toBe("1000");
  expect(later.left.toString()).toBe("1000");
  expect(later.open.find((o) => o.id === payment.obligationId)?.remaining.toString()).toBe("100");
  expect(await t.db.transaction.count({ where: { workspaceId: ws } })).toBe(transactions);

  await change(income.obligationId!, "2026-12-22", "Cobro previsto", "500");
  expect((await load()).until).toEqual(day("2026-12-22"));
  expect((await load()).left.toString()).toBe("900");
  await payObligation(t.db, ws, { obligationId: payment.obligationId!, accountId: account.id, amount: "30", date: today });
  const partial = await load();
  expect(partial.cash.toString()).toBe("970");
  expect(partial.owed.toString()).toBe("70");
  expect(partial.left.toString()).toBe("900");
  await change(payment.obligationId!, "2026-12-20", "Servicio vencido", "120");
  expect((await load()).left.toString()).toBe("880");

  await payObligation(t.db, ws, { obligationId: income.obligationId!, accountId: account.id, amount: "500", date: today });
  const collected = await load();
  expect(collected.cash.toString()).toBe("1470");
  expect(collected.nextIn).toBeUndefined();
  expect(collected.until).toEqual(day("2026-12-31"));
  expect(collected.left.toString()).toBe("1380");
  // La búsqueda puede ocultar todos los registros sin modificar el resumen.
  expect(reviewUpcoming(collected.open, { q: "inexistente", direction: "RECEIVABLE" }).shown).toHaveLength(0);
  expect(currentSpendable(collected.cash, collected.open, "ARS", today).left.toString()).toBe("1380");

  await change(payment.obligationId!, "2027-01-01", "Servicio vencido", "120");
  expect((await load()).left.toString()).toBe("1470");
}, 30_000);
