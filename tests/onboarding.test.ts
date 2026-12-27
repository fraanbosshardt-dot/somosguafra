// Bienvenida de una sola pantalla y gastos fijos desde Inicio.
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createWorkspaceForUser } from "@/server/workspace";
import { addFixedBills, completeOnboarding, nextMonthDay, saidNoBills, setNoBills, type OnboardingInput } from "@/server/onboarding";
import { dashboard, openObligations } from "@/server/ledger";
import { availableNow } from "@/server/spendable";
import { insights } from "@/server/insights";
import { readModules } from "@/lib/modules";

let t: Awaited<ReturnType<typeof startTestDb>>, n = 0;
const d = (s: string) => new Date(`${s}T00:00:00Z`), now = new Date("2026-12-27T15:00:00Z"), today = d("2026-12-27");
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
const space = async () => {
  const u = await t.db.user.create({ data: { email: `onb${++n}@audit.invalid`, name: "Prueba", passwordHash: "x" } });
  return (await createWorkspaceForUser(t.db, u.id)).id;
};
const input = (x: Partial<OnboardingInput> = {}): OnboardingInput => ({ skip: false, varies: false, balance: "500.000", income: "1.200.000", payday: "5", country: "AR", currency: "ARS", timezone: "America/Argentina/Buenos_Aires", ...x });
const left = async (ws: string) => {
  const open = await openObligations(t.db, ws, today);
  const r = await availableNow(t.db, ws, { cash: (await dashboard(t.db, ws, "ARS", today)).cash, open, currency: "ARS", today });
  return { left: r.left.toNumber(), until: r.until };
};

it("con tres datos ya muestra cuánto queda, y los gastos fijos lo corrigen", async () => {
  const ws = await space();
  expect(await completeOnboarding(t.db, ws, input(), now)).toBe(true);
  expect(await left(ws)).toEqual({ left: 500000, until: d("2027-01-05") });
  await addFixedBills(t.db, ws, [{ name: "Alquiler", amount: "180000", day: "3" }, { name: "Internet", amount: "20.000,50", day: "28" }, { name: "Colegio", amount: "90000", day: "10" }], today);
  expect((await left(ws)).left).toBe(299999.5);
  const rules = await t.db.recurringRule.findMany({ where: { workspaceId: ws, direction: "PAYABLE" }, orderBy: { description: "asc" } });
  const names = new Map((await t.db.category.findMany({ where: { workspaceId: ws } })).map((c) => [c.id, c.name]));
  expect(rules.map((r) => [r.description, names.get(r.categoryId ?? "") ?? null, r.dayOfMonth])).toEqual([["Alquiler", "Alquiler", 3], ["Colegio", null, 10], ["Internet", "Internet", 28]]);
  // Repetir el envío no duplica.
  await addFixedBills(t.db, ws, [{ name: "alquiler", amount: "180000", day: "3" }], today);
  expect(await t.db.recurringRule.count({ where: { workspaceId: ws, direction: "PAYABLE" } })).toBe(3);
});

it("dos toques seguidos no crean dos cuentas ni dos sueldos", async () => {
  const ws = await space();
  expect(await Promise.all([completeOnboarding(t.db, ws, input(), now), completeOnboarding(t.db, ws, input(), now)])).toEqual(expect.arrayContaining([true, false]));
  expect(await t.db.account.count({ where: { workspaceId: ws } })).toBe(1);
  expect(await t.db.recurringRule.count({ where: { workspaceId: ws } })).toBe(1);
});

it.each([
  [{ balance: "" }, /cuánta plata/], [{ balance: "abc" }, /No entendemos/], [{ income: "" }, /cuánto cobrás/], [{ income: "0" }, /montos/],
  [{ payday: "" }, /qué día/], [{ payday: "32" }, /qué día/], [{ payday: "5.5" }, /qué día/],
])("un dato mal escrito no guarda nada: %o", async (bad, message) => {
  const ws = await space();
  await expect(completeOnboarding(t.db, ws, input(bad), now)).rejects.toThrow(message);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws } })).onboardedAt).toBeNull();
  expect(await t.db.account.count({ where: { workspaceId: ws } })).toBe(0);
});

it("ingresos variables, saldo cero y saltar también entran", async () => {
  const a = await space(), b = await space();
  await completeOnboarding(t.db, a, input({ varies: true, balance: "0", income: "", payday: "" }), now);
  expect(await left(a)).toEqual({ left: 0, until: d("2026-12-31") });
  await completeOnboarding(t.db, b, input({ skip: true, balance: "x", alsoEnable: "inversiones" }), now);
  const w = await t.db.workspace.findUniqueOrThrow({ where: { id: b } });
  expect(w.onboardedAt).not.toBeNull();
  expect(await t.db.account.count({ where: { workspaceId: b } })).toBe(0);
  expect(readModules(w.modules)).toMatchObject({ tarjetas: true, simulador: true, inversiones: true, cereal: false, informes: false });
});

it("un gasto mal cargado no guarda los demás", async () => {
  const ws = await space(); await completeOnboarding(t.db, ws, input(), now);
  const ok = { name: "Luz", amount: "100", day: "3" };
  for (const bad of [{ name: "", amount: "1", day: "1" }, { name: "Gas", amount: "", day: "1" }, { name: "Gas", amount: "10", day: "0" }, { ...ok, name: "LUZ" }]) await expect(addFixedBills(t.db, ws, [ok, bad], today)).rejects.toThrow();
  await expect(addFixedBills(t.db, ws, [], today)).rejects.toThrow();
  expect(await t.db.recurringRule.count({ where: { workspaceId: ws, direction: "PAYABLE" } })).toBe(0);
});

it("decir que no hay gastos fijos se recuerda y deja de pedirlos", async () => {
  const ws = await space(); await completeOnboarding(t.db, ws, input(), now);
  const kinds = async () => (await insights(t.db, ws, "ARS", today)).map((x) => x.kind);
  expect(await kinds()).toContain("bills");
  await setNoBills(t.db, ws);
  const { modules } = await t.db.workspace.findUniqueOrThrow({ where: { id: ws } });
  expect(saidNoBills(modules)).toBe(true);
  expect(readModules(modules).tarjetas).toBe(true);
  expect(await kinds()).not.toContain("bills");
});

it("el próximo día del mes respeta meses cortos y cuenta el de hoy", () => {
  expect([nextMonthDay(31, d("2027-02-10")), nextMonthDay(10, d("2027-02-10")), nextMonthDay(9, d("2026-12-10"))]).toEqual([d("2027-02-28"), d("2027-02-10"), d("2027-01-09")]);
});
