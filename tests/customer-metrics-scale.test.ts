import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { funnel, retention, signupsByDay } from "@/server/admin-metrics";
import type { Db } from "@/server/ledger";
import { funnelCounts, retentionCounts, signupDayCounts } from "@/server/customer-metric-queries";

let t: Awaited<ReturnType<typeof startTestDb>>;
const now = new Date("2026-11-30T15:00:00Z");
const date = (s: string) => new Date(s);
beforeAll(async () => {
  t = await startTestDb();
  await t.db.appSetting.upsert({ where: { key: "analyticsStartedAt" }, create: { key: "analyticsStartedAt", value: "2026-10-01T00:00:00Z" }, update: { value: "2026-10-01T00:00:00Z" } });
  const ids = Array.from({ length: 300 }, (_, i) => `metric-user-${i}`);
  await t.db.user.createMany({ data: ids.map((id, i) => ({ id, name: "Persona ficticia", email: `${id}@audit.invalid`, passwordHash: "disabled", emailVerified: i % 2 === 0 ? now : null, createdAt: date(i < 100 ? "2026-10-01T12:00:00Z" : i < 200 ? "2026-11-01T12:00:00Z" : "2026-11-23T02:30:00Z") })) });
  await t.db.workspace.createMany({ data: ids.map((_, i) => ({ id: `metric-space-${i}`, name: "Espacio ficticio", onboardedAt: i % 3 === 0 ? now : null })) });
  await t.db.membership.createMany({ data: ids.map((id, i) => ({ userId: id, workspaceId: `metric-space-${i}`, role: "OWNER" })) });
  const actionIds = ids.filter((_, i) => i % 5 === 0);
  await t.db.account.createMany({ data: actionIds.map(id => ({ id: `${id}-account`, workspaceId: `metric-space-${ids.indexOf(id)}`, name: "Banco demo", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: now })) });
  await t.db.transaction.createMany({ data: actionIds.map(id => ({ workspaceId: `metric-space-${ids.indexOf(id)}`, accountId: `${id}-account`, type: "EXPENSE", direction: "OUT", amount: "1", currency: "ARS", description: "Acción demo", effectiveDate: now, economicPeriod: "2026-11" })) });
  const activity: { userId: string; day: Date }[] = [];
  for (let i = 0; i < 300; i++) {
    const cohort = date(i < 100 ? "2026-10-01" : i < 200 ? "2026-11-01" : "2026-11-22");
    if (i % 2 === 0) activity.push({ userId: ids[i], day: new Date(cohort.getTime() + 7 * 864e5) });
    if (i < 100 && i % 4 === 0) activity.push({ userId: ids[i], day: new Date(cohort.getTime() + 30 * 864e5) });
    if (i >= 200 && i % 2) activity.push({ userId: ids[i], day: date("2026-11-30") }); // D8 no equivale a D7
  }
  for (let i = 0; i < 10; i++) for (let day = 1; day <= 20; day++) activity.push({ userId: ids[i], day: date(`2026-11-${String(day).padStart(2, "0")}`) });
  await t.db.productActivity.createMany({ data: activity });
  const excluded = await t.db.workspace.create({ data: { name: "Interno", excludeFromMetrics: true, onboardedAt: now } });
  const excludedAccount = await t.db.account.create({ data: { workspaceId: excluded.id, name: "Banco interno", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: now } });
  await t.db.transaction.create({ data: { workspaceId: excluded.id, accountId: excludedAccount.id, type: "EXPENSE", direction: "OUT", amount: "1", currency: "ARS", description: "Interna", effectiveDate: now, economicPeriod: "2026-11" } });
  for (const key of ["boundary", "recent", "before", "dual", "archived", "deleted", "excluded", "viewer", "mixed"]) {
    const u = await t.db.user.create({ data: { id: `metric-${key}`, name: "Caso ficticio", email: `${key}@audit.invalid`, passwordHash: "disabled", emailVerified: ["recent", "before", "archived", "deleted", "excluded", "viewer", "mixed"].includes(key) ? now : null, deletedAt: key === "deleted" ? now : null, createdAt: date(key === "boundary" ? "2026-11-23T03:30:00Z" : key === "recent" ? "2026-11-29T12:00:00Z" : key === "before" ? "2026-09-01T12:00:00Z" : key === "archived" ? "2026-10-01T12:00:00Z" : "2026-11-01T12:00:00Z") } });
    if (["excluded", "viewer", "mixed"].includes(key)) {
      await t.db.membership.create({ data: { userId: u.id, workspaceId: key === "viewer" ? "metric-space-0" : excluded.id, role: key === "viewer" ? "VIEWER" : "OWNER" } });
      if (key === "mixed") await t.db.membership.create({ data: { userId: u.id, workspaceId: "metric-space-0", role: "VIEWER" } });
      continue;
    }
    await t.db.workspace.create({ data: { name: key, onboardedAt: ["recent", "before", "archived"].includes(key) ? now : null, archivedAt: key === "archived" ? now : null, members: { create: { userId: u.id, role: "OWNER" } } } });
    if (key === "dual") {
      await t.db.membership.create({ data: { userId: u.id, workspaceId: excluded.id, role: "OWNER" } });
      // Dos espacios incluidos tampoco duplican al titular.
      await t.db.workspace.create({ data: { name: "Otro espacio vacío", members: { create: { userId: u.id, role: "OWNER" } } } });
    }
  }
  await t.db.productActivity.createMany({ data: [
    { userId: "metric-boundary", day: date("2026-11-30") },
    { userId: "metric-before", day: date("2026-09-08") },
    { userId: "metric-dual", day: date("2026-11-08") },
    { userId: "metric-archived", day: date("2026-10-31") },
  ] });
}, 60_000);
afterAll(async () => { await t?.stop(); });

it("el embudo cuenta titulares una vez y no usa acciones de espacios excluidos o sólo compartidos", async () => {
  expect((await funnel(t.db)).map(r => r.n)).toEqual([305, 153, 103, 60]);
});
it("las altas conservan sus días UTC y omiten titulares excluidos, borrados y lectores", async () => {
  const days = await signupsByDay(t.db, 30, now);
  expect(days).toHaveLength(30);
  expect(days.reduce((n, d) => n + d.n, 0)).toBe(203);
  expect(days.find(d => d.key === "2026-11-01")?.n).toBe(101);
  expect(days.find(d => d.key === "2026-11-23")?.n).toBe(101);
  expect(days.find(d => d.key === "2026-11-29")?.n).toBe(1);
});
it("retención respeta el día argentino, el día exacto de regreso y la cohorte ya completada", async () => {
  const rows = await retention(t.db, now);
  expect(rows[0]).toMatchObject({ days: 7, eligible: 302, returned: 151, rate: 50 });
  expect(rows[1]).toMatchObject({ days: 30, eligible: 101, returned: 26 });
  expect(rows[1].rate).toBeCloseTo(26 / 101 * 100, 10);
});
it("los tres informes no descargan usuarios ni todo el historial de actividad", async () => {
  let users = 0, activity = 0;
  const db = t.db.$extends({ query: {
    user: { async findMany({ args, query }) { const rows = await query(args); users += rows.length; return rows; } },
    productActivity: { async findMany({ args, query }) { const rows = await query(args); activity += rows.length; return rows; } },
  } }) as unknown as Db;
  await funnel(db); await signupsByDay(db, 30, now); await retention(db, now);
  expect({ users, activity }).toEqual({ users: 0, activity: 0 });
});
it("los resultados agregados tienen una fila de embudo, tres días con altas y dos cohortes", async () => {
  expect(await funnelCounts(t.db)).toHaveLength(1);
  const days = await signupDayCounts(t.db, date("2026-11-01"));
  expect(days).toHaveLength(3);
  expect(days.reduce((n, d) => n + Number(d.count), 0)).toBe(203);
  expect(await retentionCounts(t.db, date("2026-10-01"), "2026-11-30")).toHaveLength(2);
});
it("la cohorte pasa a elegible al cambiar el día argentino y no a medianoche UTC", async () => {
  expect((await retention(t.db, date("2026-11-30T02:59:00Z")))[0]).toMatchObject({ eligible: 202, returned: 101 });
  expect((await retention(t.db, date("2026-11-30T03:00:00Z")))[0]).toMatchObject({ eligible: 302, returned: 151 });
});
it("el inicio de medición conserva su hora y no incluye historia anterior", async () => {
  try {
    await t.db.appSetting.update({ where: { key: "analyticsStartedAt" }, data: { value: "2026-10-01T13:00:00Z" } });
    expect((await retention(t.db, now))[0]).toMatchObject({ eligible: 201, returned: 101 });
    await t.db.appSetting.delete({ where: { key: "analyticsStartedAt" } });
    expect((await retention(t.db, now)).every(r => r.eligible === 0 && r.returned === 0 && r.rate === null)).toBe(true);
  } finally {
    await t.db.appSetting.upsert({ where: { key: "analyticsStartedAt" }, create: { key: "analyticsStartedAt", value: "2026-10-01T00:00:00Z" }, update: { value: "2026-10-01T00:00:00Z" } });
  }
});
it("los conteos no dependen de la zona horaria de la conexión SQL", async () => {
  try {
    await t.db.$executeRaw`SET TIME ZONE 'Pacific/Honolulu'`;
    expect((await signupsByDay(t.db, 30, now)).find(d => d.key === "2026-11-23")?.n).toBe(101);
    expect((await retention(t.db, now))[0]).toMatchObject({ eligible: 302, returned: 151 });
  } finally { await t.db.$executeRaw`SET TIME ZONE 'UTC'`; }
});
it("una base sin clientes mantiene ceros y tasas no aplicables", async () => {
  const empty = await startTestDb();
  try {
    expect((await funnel(empty.db)).map(r => r.n)).toEqual([0, 0, 0, 0]);
    expect((await signupsByDay(empty.db, 30, now)).every(r => r.n === 0)).toBe(true);
    expect(await retention(empty.db, now)).toEqual([{ days: 7, eligible: 0, returned: 0, rate: null }, { days: 30, eligible: 0, returned: 0, rate: null }]);
  } finally { await empty.stop(); }
});
