import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { startTestDb } from "./helpers/testdb";
import { createUserWithWorkspace } from "@/server/workspace";
import { createCard } from "@/server/cards";
import { createAccount, payObligation } from "@/server/ledger";
import { createDebt, debtDetail } from "@/server/debts";
import type { PrismaClient } from "@/generated/prisma/client";

const state = vi.hoisted(() => ({ db: undefined as PrismaClient | undefined, context: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => state.db }));
vi.mock("@/lib/auth/app-context", () => ({ requireAppContext: async () => state.context }));
vi.mock("@/lib/auth/session", () => ({ canUse: async () => false }));
vi.mock("@/components/page", () => ({ PageHead: ({ title }: { title: string }) => createElement("h1", null, title) }));
import CardDetail from "@/app/app/tarjetas/[id]/page";
import DebtPage from "@/app/app/deudas/[id]/page";

let t: Awaited<ReturnType<typeof startTestDb>>, seq = 0;
const date = new Date("2026-11-01T00:00:00Z");
beforeAll(async () => { t = await startTestDb(); state.db = t.db; }, 60000);
afterAll(async () => { await t?.stop(); });
async function setup() {
  const { workspace } = await createUserWithWorkspace(t.db, { name: "Visual", email: `visual-${seq++}@audit.invalid`, passwordHash: "fixture" });
  const account = await createAccount(t.db, workspace.id, { name: "Banco", type: "SAVINGS", currency: "ARS", initialBalance: "1000", initialDate: date });
  state.context = { workspace, plan: "FREE" };
  return { workspace, account };
}

it.each(["SIMPLE", "DETAILED"] as const)("el formulario real conserva el modo %s al editar una tarjeta", async mode => {
  const { workspace, account } = await setup();
  const card = await createCard(t.db, workspace.id, { name: "Tarjeta visual", issuer: "Demo", mode, limit: "10000", currency: "ARS", closingDay: 25, dueDay: 5, payAccountId: account.id, startDate: date });
  const html = renderToStaticMarkup(await CardDetail({ params: Promise.resolve({ id: card.id }), searchParams: Promise.resolve({ ver: "editar" }) }));
  expect(html).toContain(`<option value="${mode}" selected="">`);
  expect(html).not.toContain(`<option value="${mode === "SIMPLE" ? "DETAILED" : "SIMPLE"}" selected="">`);
});

it("la próxima cuota muestra lo pendiente después de un pago parcial", async () => {
  const { workspace, account } = await setup();
  const debt = await createDebt(t.db, workspace.id, { creditor: "Prueba parcial", kind: "Personal", principal: "100", currency: "ARS", system: "NO_INTEREST", installments: 1, startDate: date, firstDue: date });
  const detail = (await debtDetail(t.db, workspace.id, debt.id))!;
  await payObligation(t.db, workspace.id, { obligationId: detail.open[0].obligationId!, accountId: account.id, amount: "25", date });
  const html = renderToStaticMarkup(await DebtPage({ params: Promise.resolve({ id: debt.id }), searchParams: Promise.resolve({}) }));
  expect(html).toMatch(/Próxima cuota · pendiente<\/span><b>\$\s*75(?:,00)?\s*</);
  expect((await debtDetail(t.db, workspace.id, debt.id))!.next!.total.toString()).toBe("100");
});
