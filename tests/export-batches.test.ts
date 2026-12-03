import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { exportBackup, exportMovementsCsv, exportMovementsXlsx, parseCsv } from "@/server/io";
import { readXlsx } from "@/lib/xlsx";
import type { Db } from "@/server/ledger";
import { exportAccountData } from "@/server/admin-accounts";
let t: Awaited<ReturnType<typeof startTestDb>>, ws: string, accountId: string;
beforeAll(async () => {
  t = await startTestDb();
  const workspace = await t.db.workspace.create({ data: { name: "Exportación ficticia" } }); ws = workspace.id;
  const other = await t.db.workspace.create({ data: { name: "Otro espacio" } });
  const account = await t.db.account.create({ data: { workspaceId: ws, name: "Banco demo", type: "SAVINGS", currency: "ARS", initialBalance: 0, initialDate: new Date("2026-11-01") } }); accountId = account.id;
  const foreign = await t.db.account.create({ data: { workspaceId: other.id, name: "Otro banco", type: "SAVINGS", currency: "ARS", initialBalance: 0, initialDate: new Date("2026-11-01") } });
  await t.db.transaction.createMany({ data: Array.from({ length: 1001 }, (_, i) => ({ id: `export-${String(i).padStart(5, "0")}`, workspaceId: ws, accountId, type: "EXPENSE", direction: i % 2 ? "IN" : "OUT", amount: "0.10", currency: "ARS", description: `Item ${String(i).padStart(5, "0")}`, effectiveDate: new Date("2026-11-01"), economicPeriod: "2026-11" })) });
  await t.db.transaction.createMany({ data: [
    { workspaceId: ws, accountId, type: "INCOME", direction: "IN", amount: "2", currency: "USD", description: "=1+1", effectiveDate: new Date("2026-11-02"), economicPeriod: "2026-11" },
    { workspaceId: ws, accountId, type: "EXPENSE", direction: "OUT", amount: "3", currency: "ARS", description: "Octubre", effectiveDate: new Date("2026-10-01"), economicPeriod: "2026-10" },
    { workspaceId: other.id, accountId: foreign.id, type: "EXPENSE", direction: "OUT", amount: "999", currency: "ARS", description: "No exportar ajeno", effectiveDate: new Date("2026-11-01"), economicPeriod: "2026-11" },
  ] });
}, 60_000);
afterAll(async () => { await t?.stop(); });
it("CSV conserva todas las filas, signos, moneda y protección ante fórmulas, sin incluir otro espacio", async () => {
  const csv = await exportMovementsCsv(t.db, ws), rows = parseCsv(csv);
  expect(rows.rows).toHaveLength(1003);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("'=" );
  expect(csv).not.toContain("No exportar ajeno");
  expect(rows.rows.filter(row => row[7] === "-0,10")).toHaveLength(501);
  expect(rows.rows.filter(row => row[7] === "0,10")).toHaveLength(500);
});
it("Excel filtrado conserva fechas, importes y las mil una filas sin perder empates de fecha", async () => {
  const file = await exportMovementsXlsx(t.db, ws, { from: "2026-11", to: "2026-11", currency: "ARS", accountId });
  const rows = readXlsx(file);
  expect(rows).toHaveLength(1002);
  expect(new Set(rows.slice(1).map(row => row[1])).size).toBe(1001);
  expect(rows.slice(1).every(row => row[0] === "01/11/2026" && row[6] === "ARS")).toBe(true);
});
it("cada lectura de movimientos para descargar trae como máximo quinientas filas", async () => {
  const sizes: number[] = [];
  const db = t.db.$extends({ query: { transaction: { async findMany({ args, query }) { const rows = await query(args); sizes.push(rows.length); return rows; } } } }) as unknown as Db;
  await exportMovementsCsv(db, ws); await exportMovementsXlsx(db, ws);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(500);
});
it("el respaldo JSON conserva todas las filas propias y limita cada consulta del historial", async () => {
  const sizes: number[] = [];
  const db = t.db.$extends({ query: { transaction: { async findMany({ args, query }) { const rows = await query(args); sizes.push(rows.length); return rows; } } } }) as unknown as Db;
  const result = JSON.parse(await exportBackup(db, ws));
  expect(result.app).toBe("somosguafra");
  expect(result.version).toBe(2);
  expect(result.transactions).toHaveLength(1003);
  expect(new Set(result.transactions.map((r: { id: string }) => r.id)).size).toBe(1003);
  expect(result.accounts.map((r: { id: string }) => r.id)).toEqual([accountId]);
  expect(result.transactions.every((r: { workspaceId: string }) => r.workspaceId === ws)).toBe(true);
  expect(Math.max(...sizes)).toBeLessThanOrEqual(500);
});
it("no entrega un respaldo parcial si falla una página posterior", async () => {
  let reads = 0;
  const db = t.db.$extends({ query: { transaction: { async findMany({ args, query }) {
    if (++reads === 2) throw Error("synthetic-backup-page-failure");
    return query(args);
  } } } }) as unknown as Db;
  await expect(exportBackup(db, ws)).rejects.toThrow("synthetic-backup-page-failure");
  expect(reads).toBe(2);
  expect(await t.db.transaction.count({ where: { workspaceId: ws } })).toBe(1003);
  expect(JSON.parse(await exportBackup(t.db, ws)).transactions).toHaveLength(1003);
});
it("la descarga personal pagina el historial y no expone facturación de espacios invitados ni secretos", async () => {
  const user = await t.db.user.create({ data: { name: "Demo", email: "download@audit.invalid", passwordHash: "synthetic-password-hash" } });
  await t.db.membership.create({ data: { userId: user.id, workspaceId: ws, role: "VIEWER" } });
  await t.db.subscription.create({ data: { workspaceId: ws, providerRef: "owner-only-fixture" } });
  const sizes: number[] = [];
  const db = t.db.$extends({ query: { transaction: { async findMany({ args, query }) { const rows = await query(args); sizes.push(rows.length); return rows; } } } }) as unknown as Db;
  const result = await exportAccountData(db, user.id);
  expect(result.version).toBe(4);
  expect(result.spaces).toHaveLength(1);
  expect(result.spaces[0].transactions).toHaveLength(1003);
  expect(result.spaces[0].subscription).toBeUndefined();
  expect(result.spaces[0].invoices).toBeUndefined();
  expect(JSON.stringify(result)).not.toContain("owner-only-fixture");
  expect(JSON.stringify(result)).not.toContain("synthetic-password-hash");
  expect(Math.max(...sizes)).toBeLessThanOrEqual(500);
});
it("el respaldo del espacio excluye facturación por defecto y sólo la incluye con permiso del dueño", async () => {
  const workspace = await t.db.workspace.create({ data: { name: "Shared backup fixture" } });
  await t.db.subscription.create({ data: { workspaceId: workspace.id, providerRef: "private-owner-contract" } });
  await t.db.invoice.create({ data: { workspaceId: workspace.id, provider: "fixture", providerRef: "private-owner-payment", amount: "7499", currency: "ARS", status: "approved" } });
  const shared = JSON.parse(await exportBackup(t.db, workspace.id));
  expect(shared.subscription).toBeNull();
  expect(shared.invoices).toEqual([]);
  expect(JSON.stringify(shared)).not.toContain("private-owner");
  const owner = JSON.parse(await exportBackup(t.db, workspace.id, true));
  expect(owner.subscription.providerRef).toBe("private-owner-contract");
  expect(owner.invoices).toHaveLength(1);
  expect(owner.invoices[0].providerRef).toBe("private-owner-payment");
});
