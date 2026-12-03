// Cupones, exportación de datos y borrado de cuentas (derechos de la Ley 25.326).
import type { PrismaClient } from "@/generated/prisma/client";
import { exportPage, exportRows } from "./export-rows";

// ---------- Cupones ----------
export const normCode = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);

export async function checkCoupon(db: PrismaClient, raw: string, now = new Date()) {
  const code = normCode(raw);
  if (!code) return { ok: false as const, error: "Escribí el código del cupón." };
  const c = await db.coupon.findUnique({ where: { code } });
  if (!c || !c.active) return { ok: false as const, error: "Ese cupón no existe o ya no está activo." };
  if (c.expiresAt && c.expiresAt < now) return { ok: false as const, error: "Ese cupón ya venció." };
  if (c.maxUses !== null && c.uses >= c.maxUses) return { ok: false as const, error: "Ese cupón ya se usó todas las veces posibles." };
  return { ok: true as const, coupon: c };
}

export const discounted = (price: number, percentOff: number) => Math.round(price * (100 - Math.min(100, Math.max(0, percentOff)))) / 100;

// ---------- Exportar datos de una cuenta ----------
export async function exportAccountData(db: PrismaClient, userId: string) {
  return db.$transaction(async tx => {
  const exportedAt = new Date().toISOString();
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, name: true, createdAt: true, termsAcceptedAt: true, termsVersion: true, termsChannel: true, emailVerified: true, emailReminders: true, totpEnabledAt: true, lastSeenAt: true, memberships: { select: { workspaceId: true, role: true } } },
  });
  const spaces = [];
  for (const m of user.memberships) {
    const where = { workspaceId: m.workspaceId };
    const page = (cursor?: string) => exportPage(m.workspaceId, cursor);
    spaces.push({
      workspace: await tx.workspace.findUnique({ where: { id: m.workspaceId } }),
      role: m.role,
      // El invitado puede consultar los datos compartidos, pero no la facturación del dueño.
      subscription: m.role === "OWNER" ? await tx.subscription.findUnique({ where }) : undefined,
      accounts: await exportRows(cursor => tx.account.findMany(page(cursor))),
      categories: await exportRows(cursor => tx.category.findMany(page(cursor))),
      transactions: await exportRows(cursor => tx.transaction.findMany(page(cursor))),
      obligations: await exportRows(cursor => tx.obligation.findMany({ ...page(cursor), include: { payments: true } })),
      recurringRules: await exportRows(cursor => tx.recurringRule.findMany(page(cursor))),
      debts: await exportRows(cursor => tx.debt.findMany({ ...page(cursor), include: { schedule: true } })),
      creditCards: await exportRows(cursor => tx.creditCard.findMany({ ...page(cursor), include: { statements: true, plans: true, cycles: true, subscriptions: true } })),
      budgets: await exportRows(cursor => tx.budget.findMany({ ...page(cursor), include: { lines: true } })),
      goals: await exportRows(cursor => tx.goal.findMany({ ...page(cursor), include: { contributions: true } })),
      investments: await exportRows(cursor => tx.investment.findMany({ ...page(cursor), include: { movements: true, valuations: true } })),
      assets: await exportRows(cursor => tx.asset.findMany({ ...page(cursor), include: { valuations: true } })),
      grainSales: await exportRows(cursor => tx.grainSale.findMany(page(cursor))),
      manualRates: await exportRows(cursor => tx.exchangeRate.findMany(page(cursor))),
      scenarios: await exportRows(cursor => tx.scenario.findMany(page(cursor))),
      grainStocks: await exportRows(cursor => tx.grainStock.findMany(page(cursor))),
      importBatches: await exportRows(cursor => tx.importBatch.findMany(page(cursor))),
      invoices: m.role === "OWNER" ? await exportRows(cursor => tx.invoice.findMany(page(cursor))) : undefined,
    });
  }
  const publicMessages={where:{internal:false},select:{id:true,role:true,body:true,createdAt:true},orderBy:{createdAt:"asc"}} as const;
  const publicCase={id:true,code:true,userId:true,subject:true,body:true,reply:true,status:true,createdAt:true,updatedAt:true,messages:publicMessages} as const;
  const personalPage = (cursor?: string) => ({ where: { userId }, orderBy: { id: "asc" as const }, take: 500, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
  const tickets = await exportRows(cursor => tx.supportTicket.findMany({...personalPage(cursor),select:publicCase}));
  const contactMessages = await exportRows(cursor => tx.contactMessage.findMany({...personalPage(cursor),select:{...publicCase,name:true,email:true,area:true}}));
  const chatRows=await exportRows(cursor => tx.chatSession.findMany({...personalPage(cursor),select:{id:true,code:true,source:true,botResolved:true,createdAt:true,updatedAt:true,messages:publicMessages,contact:{select:{messages:publicMessages}}}}));
  const chats=chatRows.map(({id: _id,contact,messages,...chat})=>({...chat,messages:[...new Map([...messages,...(contact?.messages??[])].map(m=>[m.id,m])).values()].sort((a,b)=>a.createdAt.getTime()-b.createdAt.getTime()||a.id.localeCompare(b.id))}));

  return { version: 4, exportedAt, user, spaces, supportTickets: tickets, contactMessages, chats };
  }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
}

// ---------- Borrar una cuenta ----------
// Borra los espacios de la persona (los que es dueña, aunque los haya compartido, y donde es la única integrante),
// con todo su contenido, y después la cuenta. De los espacios de otros solo se va (se borra su membresía).
// La auditoría queda sin el vínculo a la persona (la relación es SetNull).
export async function deleteAccount(db: PrismaClient, userId: string) {
  const account = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
  const ms = await db.membership.findMany({ where: { userId }, include: { workspace: { include: { _count: { select: { members: true } } } } } });
  const solo = ms.filter((m) => m.role === "OWNER" || m.workspace._count.members <= 1).map((m) => m.workspaceId);
  // Primero impedir nuevas altas y detener TODOS los cobros externos. Ante un fallo no borrar los vínculos.
  await db.workspace.updateMany({ where: { id: { in: solo } }, data: { billingDisabledAt: new Date() } });
  const { cancelSubscription } = await import("./billing");
  for (const ws of solo) await cancelSubscription(db, ws);
  await db.$transaction(async (tx) => {
    for (const ws of solo) {
      const where = { workspaceId: ws };
      await tx.operationReceipt.deleteMany({ where });
      // Primero lo que depende de otras tablas del mismo espacio, después el resto.
      await tx.transaction.deleteMany({ where });
      await tx.obligation.deleteMany({ where });
      await tx.recurringRule.deleteMany({ where });
      await tx.debt.deleteMany({ where });
      await tx.creditCard.deleteMany({ where });
      await tx.budget.deleteMany({ where });
      await tx.goal.deleteMany({ where });
      await tx.investment.deleteMany({ where });
      await tx.asset.deleteMany({ where });
      await tx.grainSale.deleteMany({ where });
      await tx.importBatch.deleteMany({ where });
      await tx.account.deleteMany({ where });
      await tx.category.deleteMany({ where: { workspaceId: ws, parentId: { not: null } } });
      await tx.category.deleteMany({ where });
      const retained = await tx.invoice.count({ where }) || await tx.billingAgreement.count({ where });
      if (retained) {
        // Preserve only the business ledger and its opaque correlation key. No member can access it.
        // A Workspace tombstone keeps existing provider references/FKs compatible and permits late refunds.
        await tx.grainStock.deleteMany({ where });
        await tx.scenario.deleteMany({ where });
        await tx.exchangeRate.deleteMany({ where });
        await tx.workspaceInvite.deleteMany({ where });
        await tx.membership.deleteMany({ where });
        await tx.subscription.deleteMany({ where });
        await tx.emailOutbox.deleteMany({ where });
        await tx.auditLog.updateMany({ where, data: { workspaceId: null } });
        await tx.workspace.update({ where: { id: ws }, data: {
          name: "Cuenta eliminada", archivedAt: new Date(), modules: {}, extraCurrencies: [],
          onboardedAt: null, housekeptAt: null, referralCreditDays: 0,
        } });
      } else {
        await tx.workspace.delete({ where: { id: ws } });
      }
    }
    await tx.productActivity.deleteMany({ where: { userId } });
    await tx.contactMessage.deleteMany({where:{chatSession:{userId}}});
    await tx.user.delete({ where: { id: userId } });
    await tx.emailOutbox.deleteMany({ where: { to: account.email } });
  });
  return { deletedSpaces: solo.length };
}
