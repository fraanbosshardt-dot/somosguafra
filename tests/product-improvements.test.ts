// Días de gracia, sugerencias de pagos que se repiten, resumen semanal, objetivos y reglas con inicio viejo (27/12/2026).
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { createAccount, openObligations, recordMovement } from "@/server/ledger";
import { createRule, materialize, startFromNext } from "@/server/recurring";
import { recurringSuggestions } from "@/server/recurring-suggestions";
import { addContribution, createGoal, setAside } from "@/server/planning";
import { pushMessage } from "@/server/push";
import { effectivePlan } from "@/server/plans";
import { publicPlan } from "@/server/public-plan";
import { simulationParams } from "@/server/private-simulation";

let t: Awaited<ReturnType<typeof startTestDb>>, n = 0;
const d = (s: string) => new Date(`${s}T00:00:00Z`);
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function space() {
  const u = await t.db.user.create({ data: { email: `improve${++n}@audit.invalid`, name: "Prueba", passwordHash: "x" } });
  const ws = await createWorkspaceForUser(t.db, u.id);
  await t.db.workspace.update({ where: { id: ws.id }, data: { onboardedAt: new Date(), timezone: "America/Argentina/Buenos_Aires", baseCurrency: "ARS" } });
  const acc = await createAccount(t.db, ws.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "500000", initialDate: d("2026-07-01") });
  const spend = (description: string, amount: string, date: string) => recordMovement(t.db, ws.id, { kind: "EXPENSE", description, amount, accountId: acc.id, status: "PAID", effectiveDate: d(date) });
  return { user: u.id, ws: ws.id, acc: acc.id, spend };
}

it("mantiene Pro mientras se acredita la renovación, solo si la suscripción sigue autorizada", () => {
  const end = new Date("2026-12-01T12:00:00Z"), at = (h: number) => new Date(end.getTime() + h * 36e5);
  const sub = { plan: "PRO", status: "ACTIVE", provider: "mercadopago", providerRef: "a", billingCycle: "monthly", trialEndsAt: null, currentPeriodEnd: end };
  expect(effectivePlan(sub, at(-1))).toBe("PRO");
  expect(effectivePlan(sub, at(0))).toBe("PRO");
  expect(effectivePlan(sub, at(71))).toBe("PRO");
  expect(effectivePlan(sub, at(72))).toBe("FREE");
  for (const change of [{ status: "CANCELED" }, { status: "PAST_DUE" }, { provider: "manual" }, { currentPeriodEnd: null }]) expect(effectivePlan({ ...sub, ...change }, at(1))).toBe("FREE");
  expect(publicPlan(sub, true, at(5))).toMatchObject({ plan: "PRO", paid: true, access: "paid", canSubscribe: false });
});

it("sugiere lo que se carga a mano una vez por mes, y no el súper ni lo ya programado", async () => {
  const s = await space(), today = d("2026-11-10");
  for (const m of ["08", "09", "10"]) {
    await s.spend("Gimnasio", m === "10" ? "22000" : "20000", `2026-${m}-05`);
    await s.spend("Luz", "30000", `2026-${m}-12`);
    await s.spend("Super", "50000", `2026-${m}-03`); await s.spend("Super", "50000", `2026-${m}-17`);
    await s.spend("Regalo", m === "09" ? "90000" : "10000", `2026-${m}-20`);
  }
  await s.spend("Curso", "10000", "2026-08-08"); await s.spend("Curso", "10000", "2026-10-08");
  await createRule(t.db, s.ws, { direction: "PAYABLE", description: "luz", amount: "30000", currency: "ARS", frequency: "MONTHLY", startDate: d("2026-12-12") });
  const list = await recurringSuggestions(t.db, s.ws, today);
  expect(list.map((x) => x.description)).toEqual(["Gimnasio"]);
  expect(list[0]).toMatchObject({ day: 5, varies: true, months: 3, direction: "PAYABLE" });
  expect(list[0].amount.toNumber()).toBe(22000);
  expect(list[0].next).toEqual(d("2026-12-05"));
});

it("una regla con primera vez vieja arranca en la próxima fecha y no crea atrasos", async () => {
  const s = await space(), today = d("2026-11-10");
  const input = { direction: "PAYABLE" as const, description: "Alquiler", amount: "1000", currency: "ARS", frequency: "MONTHLY" as const, startDate: d("2025-01-31") };
  const fixed = startFromNext(input, today);
  expect(fixed).toMatchObject({ startDate: d("2026-11-30"), dayOfMonth: 31 });
  await createRule(t.db, s.ws, fixed); await materialize(t.db, s.ws, d("2026-12-25"));
  expect((await openObligations(t.db, s.ws, today)).map((o) => o.dueDate)).toEqual([d("2026-11-30")]);
  expect(startFromNext({ ...input, startDate: d("2026-11-01") }, today).startDate).toEqual(d("2026-11-01"));
  expect(startFromNext({ ...input, increasePct: "5" }, today).startDate).toEqual(d("2025-01-31"));
});

it("los lunes el aviso cuenta cuánto queda; los demás días, lo que vence", async () => {
  const s = await space();
  await recordMovement(t.db, s.ws, { kind: "EXPENSE", description: "Alquiler", amount: "400000", accountId: s.acc, status: "PENDING", dueDate: d("2027-01-06") });
  await recordMovement(t.db, s.ws, { kind: "INCOME", description: "Sueldo", amount: "900000", accountId: s.acc, status: "PENDING", dueDate: d("2027-01-08") });
  const monday = await pushMessage(t.db, s.user, new Date("2027-01-04T12:00:00Z"));
  expect(monday.title).toMatch(/^Te quedan \$\s100\.000 hasta el 8 ene$/);
  expect(monday.body).toContain("Alquiler (6 ene)");
  const tuesday = await pushMessage(t.db, s.user, new Date("2027-01-05T12:00:00Z"));
  expect(tuesday.title).toBe("Mañana vence Alquiler");
});

it("lo separado para objetivos se informa solo si sigue en las cuentas y la meta no se cumplió", async () => {
  const s = await space(), goal = (name: string, target: string, currency = "ARS") => createGoal(t.db, s.ws, { name, target, currency, targetDate: null, monthly: null, saved: null, today: d("2026-11-10") });
  const [a, b, c] = [await goal("Viaje", "100000"), await goal("Listo", "1000"), await goal("Dólares", "500", "USD")];
  await addContribution(t.db, s.ws, a.id, "30000", d("2026-11-01")); await addContribution(t.db, s.ws, a.id, "-5000", d("2026-11-02"));
  await addContribution(t.db, s.ws, b.id, "1000", d("2026-11-01")); await addContribution(t.db, s.ws, c.id, "100", d("2026-11-01"));
  expect((await setAside(t.db, s.ws, "ARS")).toNumber()).toBe(25000);
});

it("valida el anticipo del simulador", () => {
  const form = (x: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries({ tipo: "compra", precio: "1000", cuotas: "3", primera: "2026-12-10", interes: "sin", ...x })) f.set(k, v); return f; };
  const run = (x: Record<string, string>) => () => simulationParams(form(x), d("2026-11-10"));
  expect(run({ anticipo: "200" })).not.toThrow();
  expect(run({ anticipo: "1000" })).toThrow(/menor que el precio/);
  expect(run({ anticipo: "-1" })).toThrow(/menor que el precio/);
  expect(run({ tipo: "prestamo", anticipo: "100" })).toThrow(/solo para una compra/);
  expect(run({ anticipo: "200", interes: "con", total: "800" })).not.toThrow();
  expect(run({ anticipo: "200", interes: "con", total: "700" })).toThrow(/total de las cuotas/);
});
