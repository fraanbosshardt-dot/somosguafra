import type { Db } from "./ledger";

export const CHECKOUT_PAYMENTS_IN_FLIGHT = ["pending", "in_process", "authorized", "in_mediation"];
// Se consulta la referencia de ESTA solicitud, no un pago histórico de otro contrato.
export function checkoutPayment(db: Pick<Db, "invoice">, ws: string, agreementRef: string | null | undefined) {
  if (!agreementRef) return Promise.resolve(null);
  return db.invoice.findFirst({ where: { workspaceId: ws, agreementRef, status: { in: [...CHECKOUT_PAYMENTS_IN_FLIGHT, "approved"] } }, orderBy: { createdAt: "desc" }, select: { status: true } });
}
