import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { exportAdminCsv } from "@/server/admin-export";
import { parseCsv } from "@/server/io";
import { csvCell } from "@/lib/csv-cell";
import type { Db } from "@/server/ledger";
const state = vi.hoisted(() => ({ role: null as "OWNER" | "SUPPORT" | "VIEWER" | null, db: null as Db | null, audit: vi.fn() }));
vi.mock("@/lib/auth/admin", () => ({ getAdmin: async () => state.role ? { role: state.role } : null, adminAudit: state.audit }));
vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
import { GET } from "@/app/admin/export/[kind]/route";
let t: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  t = await startTestDb(); state.db = t.db;
  await t.db.user.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ id: `admin-export-user-${i}`, email: `admin-export-${i}@audit.invalid`, name: i === 0 ? "\t=1+1" : `Persona ${i}`, passwordHash: "disabled" })) });
  await t.db.user.create({ data: { name: "Borrado", email: "deleted-export@audit.invalid", passwordHash: "disabled", deletedAt: new Date() } });
  const ws = await t.db.workspace.create({ data: { name: "Propio", members: { create: { userId: "admin-export-user-0", role: "OWNER" } } } });
  const internal = await t.db.workspace.create({ data: { name: "Interno", excludeFromMetrics: true } });
  await t.db.invoice.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ id: `admin-export-invoice-${i}`, workspaceId: ws.id, provider: "fixture", providerRef: `provider-${i}`, status: "approved", amount: "1.25", currency: "ARS", netAmount: "1.00" })) });
  await t.db.invoice.create({ data: { workspaceId: internal.id, provider: "fixture", providerRef: "excluded-export", status: "approved", amount: "9.99", currency: "ARS" } });
}, 60_000);
afterAll(async () => { await t?.stop(); });
it("exporta todo el inventario por lotes y conserva la exclusión específica del informe financiero", async () => {
  const sizes: number[] = [];
  const db = t.db.$extends({ query: {
    user: { async findMany({ args, query }) { const rows = await query(args); sizes.push(rows.length); return rows; } },
    invoice: { async findMany({ args, query }) { const rows = await query(args); sizes.push(rows.length); return rows; } },
  } }) as unknown as Db;
  const users = await exportAdminCsv(db, "usuarios"), finance = await exportAdminCsv(db, "finanzas"), payments = await exportAdminCsv(db, "pagos");
  expect(parseCsv(users).rows).toHaveLength(501);
  expect(users).not.toContain("Borrado");
  expect(users).toContain("'\t=1+1");
  expect(parseCsv(finance).rows).toHaveLength(501);
  expect(finance).not.toContain("excluded-export");
  expect(parseCsv(payments).rows).toHaveLength(502);
  expect(payments).toContain("excluded-export");
  expect(Math.max(...sizes)).toBeLessThanOrEqual(500);
});
it("la descarga administrativa sigue bloqueada para visitantes, lectores y soporte", async () => {
  for (const role of [null, "VIEWER", "SUPPORT"] as const) {
    state.role = role;
    const r = await GET(new Request("http://localhost/admin/export/finanzas"), { params: Promise.resolve({ kind: "finanzas" }) });
    expect(r.status).toBe(403);
  }
  expect(state.audit).not.toHaveBeenCalled();
});
it("el dueño puede descargar con cabeceras privadas y queda auditoría; un tipo desconocido no se exporta", async () => {
  state.role = "OWNER";
  const r = await GET(new Request("http://localhost/admin/export/finanzas"), { params: Promise.resolve({ kind: "finanzas" }) });
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  expect([...new Uint8Array(await r.arrayBuffer()).slice(0, 3)]).toEqual([239, 187, 191]);
  expect(state.audit).toHaveBeenCalledOnce();
  expect((await GET(new Request("http://localhost/admin/export/otro"), { params: Promise.resolve({ kind: "otro" }) })).status).toBe(404);
});
it("el escape común cubre controles y variantes de fórmula sin transformar un importe negativo válido", () => {
  for (const value of ["=1+1", "+1+1", "@x", "-cmd", "\t=1", "\r=1", "\n=1", "＝1", "＋1", "－1", "＠x"]) expect(csvCell(value).startsWith('"\'')).toBe(true);
  expect(csvCell("-123,45")).toBe('"-123,45"');
  expect(csvCell('texto; "citado"')).toBe('"texto; ""citado"""');
});
