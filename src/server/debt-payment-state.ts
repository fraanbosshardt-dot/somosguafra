import type { DataClient } from "./workspace-lock";
import { dec, ZERO } from "@/lib/money";

// Contar sólo movimientos vigentes reconoce también reversas antiguas que no
// conservaron notes. Nunca volver a sumar el original de un pago anulado.
export async function manualDebtPaid(db: DataClient, workspaceId: string, debtId: string) {
  const totals = await db.transaction.groupBy({ by: ["direction"], where: { workspaceId, type: "DEBT_PAYMENT", notes: `debt:${debtId}`, reversalOfId: null, reversedBy: null }, _sum: { amount: true } });
  return totals.reduce((sum, row) => sum.plus(row.direction === "OUT" ? dec(row._sum.amount ?? 0) : dec(row._sum.amount ?? 0).neg()), ZERO);
}

export async function debtForPayment(db: DataClient, workspaceId: string, payment: { type: string; obligationId: string | null; notes: string | null; reversalOfId?: string | null }) {
  if (payment.type !== "DEBT_PAYMENT") return null;
  let debtId: string | null = null;
  if (payment.obligationId) {
    const ob = await db.obligation.findFirst({ where: { id: payment.obligationId, workspaceId }, select: { sourceType: true, sourceId: true } });
    if (ob?.sourceType === "debt") debtId = ob.sourceId;
  } else {
    const notes = payment.notes ?? (payment.reversalOfId ? (await db.transaction.findFirst({ where: { id: payment.reversalOfId, workspaceId }, select: { notes: true } }))?.notes : null);
    debtId = notes?.startsWith("debt:") ? notes.slice(5) : null;
  }
  return debtId ? db.debt.findFirst({ where: { id: debtId, workspaceId }, select: { id: true, principal: true, status: true, _count: { select: { schedule: true } } } }) : null;
}

export type PaymentDebt = Awaited<ReturnType<typeof debtForPayment>>;
export function structuredDebtPayment(debt: PaymentDebt, payment: { obligationId: string | null }) {
  return !!debt && (debt.status === "CANCELLED" || (!payment.obligationId && debt._count.schedule > 0));
}

export async function refreshManualDebt(db: DataClient, workspaceId: string, debt: PaymentDebt) {
  if (!debt || debt._count.schedule || debt.status === "CANCELLED") return;
  const paid = await manualDebtPaid(db, workspaceId, debt.id);
  await db.debt.updateMany({ where: { id: debt.id, workspaceId, status: { in: ["ACTIVE", "PAID"] } }, data: { status: paid.gte(debt.principal) ? "PAID" : "ACTIVE" } });
}
