import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { assertLocalRestore } from "@/lib/backup";
import { reserveSecurityAttempt } from "@/server/security-limits";
import { createWorkspaceForUser } from "@/server/workspace";
import { startCheckout } from "@/server/billing";
import { createCard, cardPurchase, closeStatements } from "@/server/cards";
import { accountBalances, createAccount } from "@/server/ledger";
import { cancelDebt, createDebt, debtDetail, payDebtOnAccount, prepayDebt } from "@/server/debts";
import { holdingTrade } from "@/server/wealth";
import { createGrainSale, deleteGrainSale, setGrainStock } from "@/server/grain";
import { exportBackup, exportMovementsCsv, parseCsv } from "@/server/io";
import { exportAccountData } from "@/server/admin-accounts";
// Optional locally, mandatory in CI (isolated PostgreSQL service). Never accept a remote database.
const url = process.env.TEST_DATABASE_URL;
let clients: PrismaClient[] = [];
const scope = `ci-${randomUUID()}`;
beforeAll(async () => {
  if (!url) return;
  assertLocalRestore(url);
  if (!new URL(url).pathname.endsWith("_test")) throw Error("La base de pruebas debe terminar en _test.");
  clients = [1, 2].map(() => new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 3 }) }));
  if (await clients[0].user.count() || await clients[0].workspace.count()) throw Error("Las pruebas necesitan una base local nueva y sin usuarios. No se modificó ningún dato.");
});
afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await Promise.all(clients.map(c => c.$disconnect())); });
it.skipIf(!url)("independent PostgreSQL pools enforce the shared quota during concurrent requests", async () => {
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) => reserveSecurityAttempt(clients[i % 2], scope, [{ key: "same-user", limit: 5, windowMs: 60_000 }])));
  expect(results.filter(Boolean)).toHaveLength(5);
});
it.skipIf(!url)("independent pools create only one remote checkout reservation", async () => {
  const [db, other] = clients;
  const u = await db.user.create({ data: { email: `${scope}@audit.invalid`, name: "Fixture", passwordHash: "" } });
  const w = await createWorkspaceForUser(db, u.id);
  await db.appSetting.upsert({ where: { key: "plans" }, create: { key: "plans", value: { pricesArs: { monthly: 7499, yearly: 74990 } } }, update: { value: { pricesArs: { monthly: 7499, yearly: 74990 } } } });
  vi.stubEnv("MP_ACCESS_TOKEN", "mock-only"); vi.stubEnv("MP_WEBHOOK_SECRET", "mock-only");
  let posts = 0; let contract: Record<string, unknown> | null = null;
  vi.stubGlobal("fetch", vi.fn(async (input: string, options?: RequestInit) => {
    const path = new URL(input).pathname;
    if (path === "/preapproval" && options?.method === "POST") {
      posts++; await new Promise(r => setTimeout(r, 50));
      contract = { ...JSON.parse(String(options.body)), id: `${scope}-contract`, init_point: `https://www.mercadopago.com.ar/subscriptions/checkout?preapproval_id=${scope}` };
      return Response.json(contract);
    }
    if (path === `/preapproval/${scope}-contract` && contract) return Response.json(contract);
    throw Error("Real network is forbidden in this test");
  }));
  const results = await Promise.allSettled([db, other].map(c => startCheckout(c, w.id, u.email, "monthly", "https://example.invalid/return")));
  expect(results.some(r => r.status === "fulfilled")).toBe(true);
  expect(posts).toBe(1);
  expect(await db.billingAgreement.count({ where: { workspaceId: w.id } })).toBe(1);
});
it.skipIf(!url)("independent pools close a card once without duplicate fees or obligations", async () => {
  const [db, other] = clients;
  const date = (s: string) => new Date(`${s}T00:00:00Z`);
  const w = await db.workspace.create({ data: { name: "Synthetic card closing" } });
  const card = await createCard(db, w.id, { issuer: "Demo", name: "Demo", limit: "100000", currency: "ARS", closingDay: 25, dueDay: 5, monthlyFee: "300", startDate: date("2026-11-01") });
  await db.creditCard.update({ where: { id: card.id }, data: { createdAt: date("2026-10-26") } });
  await cardPurchase(db, w.id, { cardId: card.id, description: "Demo purchase", amount: "10000", date: date("2026-11-10") });
  await Promise.all([db, other].map(c => closeStatements(c, w.id, date("2026-11-26"))));
  const statements = await db.cardStatement.findMany({ where: { cardId: card.id } });
  expect(statements).toHaveLength(1);
  expect(statements[0].totalAmount.toFixed(2)).toBe("10300.00");
  expect(await db.obligation.count({ where: { workspaceId: w.id, sourceType: "card" } })).toBe(1);
  expect(await db.transaction.count({ where: { workspaceId: w.id, idempotencyKey: { startsWith: "cardfee:" } } })).toBe(1);
});
async function debtFixture(scheduled = false) {
  const db = clients[0], date = new Date("2026-11-01");
  const ws = await db.workspace.create({ data: { name: "Independent debt fixture" } });
  const account = await createAccount(db, ws.id, { name: "Banco demo", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  const debt = await createDebt(db, ws.id, { creditor: "Demo", kind: "Personal", principal: "100", currency: "ARS", system: scheduled ? "NO_INTEREST" : "NONE", installments: scheduled ? 2 : 0, startDate: date, firstDue: date });
  return { ws: ws.id, date, accountId: account.id, debtId: debt.id };
}
it.skipIf(!url)("independent pools replay one debt payment receipt without another debit", async () => {
  const s = await debtFixture(), input = { ...s, amount: "75", operationKey: randomUUID() };
  await Promise.all(clients.map(db => payDebtOnAccount(db, s.ws, input)));
  expect((await accountBalances(clients[0], s.ws)).get(s.accountId)!.toFixed(2)).toBe("925.00");
  expect(await clients[0].operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(1);
});
it.skipIf(!url)("independent pools cannot pay more than the remaining debt capital", async () => {
  const s = await debtFixture();
  const results = await Promise.allSettled(clients.map(db => payDebtOnAccount(db, s.ws, { ...s, amount: "75" })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await debtDetail(clients[0], s.ws, s.debtId))!.remainingCapital.toFixed(2)).toBe("25.00");
  expect((await accountBalances(clients[0], s.ws)).get(s.accountId)!.toFixed(2)).toBe("925.00");
});
it.skipIf(!url)("independent pools retry a completed debt cancellation without paying twice", async () => {
  const s = await debtFixture(), input = { ...s, amount: "100", operationKey: randomUUID() };
  await Promise.all(clients.map(db => cancelDebt(db, s.ws, input)));
  expect((await accountBalances(clients[0], s.ws)).get(s.accountId)!.toFixed(2)).toBe("900.00");
  expect((await clients[0].debt.findUniqueOrThrow({ where: { id: s.debtId } })).status).toBe("CANCELLED");
  expect(await clients[0].operationReceipt.count({ where: { workspaceId: s.ws } })).toBe(1);
});
it.skipIf(!url)("a batched export keeps one snapshot while another pool edits a later row", async () => {
  const [db, writer] = clients, date = new Date("2026-11-01");
  const ws = await db.workspace.create({ data: { name: "Snapshot export fixture" } });
  const account = await createAccount(db, ws.id, { name: "Banco demo", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: date });
  const ids = Array.from({ length: 1001 }, (_, i) => `${scope}-row-${String(i).padStart(5, "0")}`);
  await db.transaction.createMany({ data: ids.map((id, i) => ({ id, workspaceId: ws.id, accountId: account.id, type: "EXPENSE", direction: "OUT", amount: "1", currency: "ARS", description: `Item ${i}`, effectiveDate: date, economicPeriod: "2026-11" })) });
  let edited = false;
  const reader = db.$extends({ query: { transaction: { async findMany({ args, query }) {
    const rows = await query(args);
    if (!edited) { edited = true; await writer.transaction.update({ where: { id: ids[1000] }, data: { amount: "99.91" } }); }
    return rows;
  } } } }) as unknown as PrismaClient;
  const rows = parseCsv(await exportMovementsCsv(reader, ws.id)).rows;
  expect(rows).toHaveLength(1001);
  expect(rows.find(r => r[1] === "Item 1000")?.[7]).toBe("-1,00");
  expect((await writer.transaction.findUniqueOrThrow({ where: { id: ids[1000] } })).amount.toFixed(2)).toBe("99.91");
});
it.skipIf(!url)("independent pools cannot sell the same investment units twice", async () => {
  const [db] = clients, date = new Date("2026-12-01");
  const w = await db.workspace.create({ data: { name: "Investment concurrency fixture" } });
  const account = await createAccount(db, w.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  const inv = await db.investment.create({ data: { workspaceId: w.id, name: "Demo", kind: "Acción", currency: "ARS", ticker: "DEMO", assetClass: "AR_STOCK" } });
  await holdingTrade(db, w.id, { investmentId: inv.id, side: "BUY", quantity: "1", total: "100", accountId: account.id, date });
  const results = await Promise.allSettled(clients.map(client => holdingTrade(client, w.id, { investmentId: inv.id, side: "SELL", quantity: "0.75", total: "75", accountId: account.id, date })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await db.investmentMovement.count({ where: { investmentId: inv.id, kind: "SELL" } })).toBe(1);
  expect((await accountBalances(db, w.id)).get(account.id)!.toFixed(2)).toBe("975.00");
});
async function grainFixture() {
  const [db] = clients, date = new Date("2026-12-01");
  const w = await db.workspace.create({ data: { name: "Grain concurrency fixture" } });
  const account = await createAccount(db, w.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  await setGrainStock(db, w.id, { grain: "Soja", tonnes: "10", pricePerTonne: "100", currency: "ARS" });
  return { ws: w.id, accountId: account.id, input: { grain: "Soja", tonnes: "3", pricePerTonne: "100", priceCurrency: "ARS", taxPct: "0", saleDate: date, collectDate: date, accountId: account.id, collected: true, replacePlanned: false } };
}
it.skipIf(!url)("independent pools validate stock after locking and cannot consume more than is recorded", async () => {
  const s = await grainFixture(), [db] = clients;
  const results = await Promise.allSettled(clients.map(client => createGrainSale(client, s.ws, { ...s.input, tonnes: "6" })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect(await db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(1);
  expect((await db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("4.000");
  expect((await accountBalances(db, s.ws)).get(s.accountId)!.toFixed(2)).toBe("1600.00");
});
it.skipIf(!url)("independent pools replay one grain receipt without another collection or stock movement", async () => {
  const s = await grainFixture(), [db] = clients, input = { ...s.input, operationKey: randomUUID() };
  const results = await Promise.all(clients.map(client => createGrainSale(client, s.ws, input)));
  expect(results[0].id).toBe(results[1].id);
  expect(await db.grainSale.count({ where: { workspaceId: s.ws } })).toBe(1);
  expect((await db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("7.000");
  expect((await accountBalances(db, s.ws)).get(s.accountId)!.toFixed(2)).toBe("1300.00");
});
it.skipIf(!url)("independent pools reverse a grain sale only once", async () => {
  const s = await grainFixture(), [db] = clients;
  const sale = await createGrainSale(db, s.ws, s.input);
  const results = await Promise.allSettled(clients.map(client => deleteGrainSale(client, s.ws, sale.id)));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await db.grainStock.findFirstOrThrow({ where: { workspaceId: s.ws } })).tonnes.toFixed(3)).toBe("10.000");
  expect((await accountBalances(db, s.ws)).get(s.accountId)!.toFixed(2)).toBe("1000.00");
  expect(await db.transaction.count({ where: { workspaceId: s.ws, reversalOfId: { not: null } } })).toBe(1);
});
it.skipIf(!url)("independent pools cannot prepay the same remaining capital twice", async () => {
  const s = await debtFixture(true), [db] = clients;
  const results = await Promise.allSettled(clients.map(client => prepayDebt(client, s.ws, { ...s, amount: "60", mode: "cuota" })));
  expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  expect((await debtDetail(db, s.ws, s.debtId))!.remainingCapital.toFixed(2)).toBe("40.00");
  expect((await accountBalances(db, s.ws)).get(s.accountId)!.toFixed(2)).toBe("940.00");
});
it.skipIf(!url).each(["workspace", "personal"] as const)("a %s JSON export keeps accounts and movements from the same snapshot during an edit", async kind => {
  const [db, writer] = clients, date = new Date("2026-12-01");
  const ws = await db.workspace.create({ data: { name: "JSON snapshot fixture" } });
  const user = await db.user.create({ data: { email: `${randomUUID()}@audit.invalid`, name: "Synthetic export", passwordHash: "" } });
  await db.membership.create({ data: { workspaceId: ws.id, userId: user.id, role: "OWNER" } });
  const account = await createAccount(db, ws.id, { name: "Original account", type: "SAVINGS", currency: "ARS", initialBalance: "0", initialDate: date });
  const movement = await db.transaction.create({ data: { workspaceId: ws.id, accountId: account.id, type: "INCOME", direction: "IN", amount: "10", currency: "ARS", description: "Original movement", effectiveDate: date, economicPeriod: "2026-12" } });
  let release!: () => void;
  const edited = new Promise<void>(resolve => { release = resolve; });
  const reader = db.$extends({ query: {
    account: { async findMany({ args, query }) {
      const rows = await query(args);
      await writer.$transaction(async tx => {
        await tx.account.update({ where: { id: account.id }, data: { name: "Edited account" } });
        await tx.transaction.update({ where: { id: movement.id }, data: { description: "Edited movement", amount: "20" } });
      });
      release();
      return rows;
    } },
    transaction: { async findMany({ args, query }) { await edited; return query(args); } },
  } }) as unknown as PrismaClient;
  // La ruta personal serializa Decimal a JSON; comprobar el mismo formato
  // externo en ambas descargas, no la representación interna de Prisma.
  const backup = JSON.parse(kind === "workspace" ? await exportBackup(reader, ws.id) : JSON.stringify((await exportAccountData(reader, user.id)).spaces[0]));
  expect(backup.accounts[0].name).toBe("Original account");
  expect(backup.transactions.find((r: { id: string }) => r.id === movement.id)).toMatchObject({ description: "Original movement", amount: "10" });
  expect((await writer.transaction.findUniqueOrThrow({ where: { id: movement.id } })).amount.toFixed(2)).toBe("20.00");
});
