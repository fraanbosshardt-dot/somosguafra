import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { needsPreparation, prepareWorkspace } from "@/server/workspace-preparation";
import { createCard, cardPurchase } from "@/server/cards";
import type { Db } from "@/server/ledger";

const d = (s: string) => new Date(s);
const ar = "America/Argentina/Buenos_Aires";
const now = d("2026-11-30T15:00:00Z");
beforeEach(() => { vi.spyOn(Date, "now").mockReturnValue(now.getTime()); });
afterEach(() => { vi.restoreAllMocks(); });
describe("vigencia por zona del espacio", () => {
  it("recalcula al cambiar el día local, aunque sólo hayan pasado diez minutos", () => {
    expect(needsPreparation(d("2026-11-30T02:55:00Z"), ar, d("2026-11-30T03:05:00Z"))).toBe(true);
  });
  it("no confunde el cambio de día UTC con el día del espacio", () => {
    expect(needsPreparation(d("2026-11-29T23:55:00Z"), ar, d("2026-11-30T00:05:00Z"))).toBe(false);
  });
  it("respeta medianoche en zonas positivas y mantiene la caducidad de quince minutos", () => {
    expect(needsPreparation(d("2026-11-29T14:55:00Z"), "Asia/Tokyo", d("2026-11-29T15:05:00Z"))).toBe(true);
    expect(needsPreparation(d("2026-11-30T10:00:00Z"), ar, d("2026-11-30T10:16:00Z"))).toBe(true);
    expect(needsPreparation(d("2026-11-30T10:00:00Z"), ar, d("2026-11-30T10:15:00Z"))).toBe(true);
    expect(needsPreparation(d("2026-11-30T10:00:00Z"), ar, d("2026-11-30T10:10:00Z"))).toBe(false);
    expect(needsPreparation(null, ar, d("2026-11-30T10:00:00Z"))).toBe(true);
  });
});
let t: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => { t = await startTestDb(); }, 60_000);
afterAll(async () => { await t?.stop(); });
async function workspace() {
  return t.db.workspace.create({ data: { name: "Preparación ficticia", timezone: ar } });
}
it("varias navegaciones esperan una sola generación y luego releen la marca persistida", async () => {
  const ws = await workspace();
  await t.db.recurringRule.create({ data: { workspaceId: ws.id, description: "Demo", amount: "100", currency: "ARS", direction: "PAYABLE", frequency: "MONTHLY", startDate: d("2026-11-01") } });
  let generations = 0;
  const db = t.db.$extends({ query: { recurringRule: { async findMany({ args, query }) { generations++; return query(args); } } } }) as unknown as Db;
  await Promise.all(Array.from({ length: 5 }, () => prepareWorkspace(db, ws.id)));
  expect(generations).toBe(1);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).not.toBeNull();
  const total = await t.db.obligation.count({ where: { workspaceId: ws.id } });
  expect(total).toBeGreaterThan(0);
  await prepareWorkspace(db, ws.id);
  expect(generations).toBe(1);
  expect(await t.db.obligation.count({ where: { workspaceId: ws.id } })).toBe(total);
  await t.db.workspace.update({ where: { id: ws.id }, data: { housekeptAt: d("2026-11-01") } });
  await prepareWorkspace(db, ws.id);
  expect(generations).toBe(2); // no queda un resultado memorizado que oculte la marca real
  expect(await t.db.obligation.count({ where: { workspaceId: ws.id } })).toBe(total);
});
it("un error llega a todos los que esperan, no marca éxito y permite reintentar sin duplicar", async () => {
  const ws = await workspace();
  const card = await createCard(t.db, ws.id, { issuer: "Demo", name: "Demo", currency: "ARS", limit: "10000", closingDay: 25, dueDay: 5, monthlyFee: "300", startDate: d("2026-11-01") });
  await t.db.creditCard.update({ where: { id: card.id }, data: { createdAt: d("2026-10-26") } });
  await cardPurchase(t.db, ws.id, { cardId: card.id, description: "Demo", amount: "1000", date: d("2026-11-10") });
  let fail = true;
  const db = t.db.$extends({ query: { cardStatement: { async create({ args, query }) { if (fail) throw Error("prepare-fixture-failure"); return query(args); } } } }) as unknown as Db;
  const results = await Promise.allSettled([prepareWorkspace(db, ws.id), prepareWorkspace(db, ws.id)]);
  expect(results.every(r => r.status === "rejected")).toBe(true);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).toBeNull();
  expect(await t.db.cardStatement.count({ where: { cardId: card.id } })).toBe(0);
  fail = false;
  await prepareWorkspace(db, ws.id);
  expect(await t.db.cardStatement.count({ where: { cardId: card.id } })).toBe(1);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).not.toBeNull();
});
it("cruzar medianoche durante el trabajo no da por preparado el día siguiente", async () => {
  const ws = await workspace();
  const start = d("2026-11-30T02:55:00Z"), finish = d("2026-11-30T03:05:00Z");
  vi.mocked(Date.now).mockReturnValue(start.getTime());
  let generations = 0;
  const db = t.db.$extends({ query: { recurringRule: { async findMany({ args, query }) {
    generations++;
    const rows = await query(args);
    vi.mocked(Date.now).mockReturnValue(finish.getTime());
    return rows;
  } } } }) as unknown as Db;
  await prepareWorkspace(db, ws.id);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).toEqual(start);
  await prepareWorkspace(db, ws.id);
  expect(generations).toBe(2);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).toEqual(finish);
});
it("cada espacio mantiene su propia preparación", async () => {
  const a = await workspace(), b = await workspace();
  let generations = 0;
  const db = t.db.$extends({ query: { recurringRule: { async findMany({ args, query }) { generations++; return query(args); } } } }) as unknown as Db;
  await Promise.all([prepareWorkspace(db, a.id), prepareWorkspace(db, b.id)]);
  expect(generations).toBe(2);
  const rows = await t.db.workspace.findMany({ where: { id: { in: [a.id, b.id] } } });
  expect(rows.every(w => w.housekeptAt?.getTime() === now.getTime())).toBe(true);
});
it("un trabajo que termina tarde no reemplaza una marca más nueva de otra instancia", async () => {
  const ws = await workspace(), newer = new Date(now.getTime() + 60_000);
  const db = t.db.$extends({ query: { workspace: { async updateMany({ args, query }) {
    // Simula otra finalización entre las lecturas y la escritura condicional.
    await t.db.workspace.update({ where: { id: ws.id }, data: { housekeptAt: newer } });
    return query(args);
  } } } }) as unknown as Db;
  await prepareWorkspace(db, ws.id);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ws.id } })).housekeptAt).toEqual(newer);
});
