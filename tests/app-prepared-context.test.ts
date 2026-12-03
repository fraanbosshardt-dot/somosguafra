import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { startTestDb } from "./helpers/testdb";
import type { Db } from "@/server/ledger";
import type { requireWorkspace } from "@/lib/auth/session";
type Context = Awaited<ReturnType<typeof requireWorkspace>>;
const state = vi.hoisted(() => ({ db: null as Db | null, ctx: null as Context | null, authError: false }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/auth/session", () => ({ requireWorkspace: async () => {
  if (state.authError) throw Error("authentication-required-fixture");
  return state.ctx;
} }));
import { requireAppContext } from "@/lib/auth/app-context";

let t: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => { t = await startTestDb(); }, 60_000);
beforeEach(async () => {
  vi.stubEnv("ADMIN_EMAILS", "");
  vi.spyOn(Date, "now").mockReturnValue(new Date("2026-11-30T15:00:00Z").getTime());
  const ws = await t.db.workspace.create({ data: { name: "Contexto ficticio", onboardedAt: new Date() } });
  state.db = t.db;
  state.ctx = { workspace: ws, user: { id: "synthetic-user", email: "read-context@audit.invalid" }, membership: { role: "VIEWER" }, plan: "FREE" } as unknown as Context;
  state.authError = false;
});
afterEach(async () => {
  vi.restoreAllMocks(); vi.unstubAllEnvs();
  await t.db.appSetting.deleteMany({ where: { key: "system" } });
});
afterAll(async () => { await t?.stop(); });
it("una página paralela espera la generación antes de leer sus pendientes", async () => {
  const ws = state.ctx!.workspace.id;
  await t.db.recurringRule.create({ data: { workspaceId: ws, description: "Cobro demo", direction: "RECEIVABLE", amount: "100", currency: "ARS", frequency: "MONTHLY", startDate: new Date("2026-11-01") } });
  let enter!: () => void, release!: () => void, reads = 0;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  const db = t.db.$extends({ query: {
    recurringRule: { async findMany({ args, query }) { enter(); await gate; return query(args); } },
    obligation: { async count({ args, query }) { reads++; return query(args); } },
  } }) as unknown as Db;
  state.db = db;
  const page = (async () => { const ctx = await requireAppContext(); return db.obligation.count({ where: { workspaceId: ctx.workspace.id } }); })();
  const layout = requireAppContext();
  try {
    expect(await Promise.race([entered.then(() => "preparing"), page.then(() => "read")])).toBe("preparing");
    expect(reads).toBe(0);
  } finally { release(); await Promise.allSettled([page, layout]); }
  expect(await page).toBeGreaterThan(0);
  expect((await layout).membership.role).toBe("VIEWER");
  expect((await layout).plan).toBe("FREE");
});
it("sin autenticación no consulta ajustes, roles ni prepara un espacio", async () => {
  state.authError = true;
  state.db = t.db.$extends({ query: { appSetting: { async findUnique() { throw Error("database-before-auth-fixture"); } } } }) as unknown as Db;
  await expect(requireAppContext()).rejects.toThrow("authentication-required-fixture");
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: state.ctx!.workspace.id } })).housekeptAt).toBeNull();
});
it("mantenimiento conserva la pantalla del cliente y no inicia preparación", async () => {
  await t.db.appSetting.create({ data: { key: "system", value: { maintenance: true } } });
  let generations = 0;
  state.db = t.db.$extends({ query: { recurringRule: { async findMany({ args, query }) { generations++; return query(args); } } } }) as unknown as Db;
  const ctx = await requireAppContext();
  expect(ctx.sys.maintenance).toBe(true);
  expect(ctx.role).toBeNull();
  expect(generations).toBe(0);
  expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ctx.workspace.id } })).housekeptAt).toBeNull();
});
it("el equipo mantiene su acceso durante mantenimiento sin elevar el rol del espacio", async () => {
  await t.db.appSetting.create({ data: { key: "system", value: { maintenance: true } } });
  await t.db.adminMember.create({ data: { email: state.ctx!.user.email, role: "SUPPORT" } });
  try {
    const ctx = await requireAppContext();
    expect(ctx.role).toBe("SUPPORT");
    expect(ctx.membership.role).toBe("VIEWER");
    expect(ctx.plan).toBe("FREE");
    expect((await t.db.workspace.findUniqueOrThrow({ where: { id: ctx.workspace.id } })).housekeptAt).not.toBeNull();
  } finally { await t.db.adminMember.deleteMany({ where: { email: state.ctx!.user.email } }); }
});
it("si falla preparar, la página no llega a consultar sus datos financieros", async () => {
  let reads = 0;
  const db = t.db.$extends({ query: {
    recurringRule: { async findMany() { throw Error("preparation-blocked-fixture"); } },
    obligation: { async count({ args, query }) { reads++; return query(args); } },
  } }) as unknown as Db;
  state.db = db;
  const page = (async () => { const ctx = await requireAppContext(); return db.obligation.count({ where: { workspaceId: ctx.workspace.id } }); })();
  await expect(page).rejects.toThrow("preparation-blocked-fixture");
  expect(reads).toBe(0);
});
