import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { materialize } from "@/server/recurring";
import type { Db } from "@/server/ledger";

let t: Awaited<ReturnType<typeof startTestDb>>, ws: string;
beforeAll(async () => {
  t = await startTestDb();
  const fixture = await createUserWithWorkspace(t.db, { name: "Fixture", email: "batch-fixture@audit.invalid", passwordHash: "disabled" });
  ws = fixture.workspace.id;
  await t.db.recurringRule.createMany({ data: Array.from({ length: 1000 }, (_, i) => ({ workspaceId: ws, description: `Regla ${i}`, direction: "PAYABLE", amount: "100", currency: "ARS", frequency: "MONTHLY", dayOfMonth: 1, startDate: new Date("2026-11-01") })) });
}, 60_000);
afterAll(async () => { await t?.stop(); });

it("genera dos mil pendientes con lotes acotados, conserva montos y no repite pagos cancelados", async () => {
  const batches: number[] = [];
  const db = t.db.$extends({ query: { obligation: { async createMany({ args, query }) {
    batches.push(Array.isArray(args.data) ? args.data.length : 1);
    return query(args);
  } } } }) as unknown as Db;
  expect(await materialize(db, ws, new Date("2026-12-31"))).toBe(2000);
  expect(batches.length).toBeLessThanOrEqual(4);
  expect(Math.max(...batches)).toBeLessThanOrEqual(500);
  const totals = await t.db.obligation.aggregate({ where: { workspaceId: ws }, _sum: { amount: true }, _count: true });
  expect(totals._count).toBe(2000); expect(totals._sum.amount?.toFixed(2)).toBe("200000.00");
  const one = await t.db.obligation.findFirstOrThrow({ where: { workspaceId: ws } });
  await t.db.obligation.update({ where: { id: one.id }, data: { status: "CANCELLED" } });
  expect(await materialize(db, ws, new Date("2026-12-31"))).toBe(0);
  expect(await t.db.obligation.count({ where: { workspaceId: ws } })).toBe(2000);
  expect((await t.db.obligation.findUniqueOrThrow({ where: { id: one.id } })).status).toBe("CANCELLED");
});
it("un fallo en el segundo lote revierte el primero y permite reintentar completo", async () => {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Fixture", email: "batch-rollback@audit.invalid", passwordHash: "disabled" });
  await t.db.recurringRule.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ workspaceId: workspace.id, description: `Regla ${i}`, direction: "RECEIVABLE", amount: "100", currency: "ARS", frequency: "MONTHLY", dayOfMonth: 1, startDate: new Date("2026-11-01") })) });
  let calls = 0;
  const fail = t.db.$extends({ query: { obligation: { async createMany({ args, query }) {
    calls++;
    if (calls === 2) throw new Error("batch-failure-fixture");
    return query(args);
  } } } }) as unknown as Db;
  await expect(materialize(fail, workspace.id, new Date("2026-11-30"))).rejects.toThrow("batch-failure-fixture");
  expect(await t.db.obligation.count({ where: { workspaceId: workspace.id } })).toBe(0);
  expect(await materialize(t.db, workspace.id, new Date("2026-11-30"))).toBe(501);
});
