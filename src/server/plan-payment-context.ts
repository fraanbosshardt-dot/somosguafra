import type { Db } from "./ledger";
import { checkoutPayment, CHECKOUT_PAYMENTS_IN_FLIGHT } from "./checkout-state";

type Subscription = { status: string; provider?: string | null; providerRef?: string | null } | null;
type Agreement = { status: string; providerRef?: string | null } | null | undefined;

export async function planPaymentContext(db: Pick<Db, "invoice">, workspaceId: string, sub: Subscription, agreement: Agreement) {
  // El pago del contrato vigente y el de un intento nuevo son dimensiones distintas.
  const activeRef = sub?.provider === "mercadopago" && ["ACTIVE", "PAST_DUE"].includes(sub.status) ? sub.providerRef : null;
  const reference = activeRef ?? agreement?.providerRef ?? (sub?.provider === "mercadopago" ? sub.providerRef : null);
  const [payment, processing, inFlight] = await Promise.all([
    // Sin referencia conocida se conserva la revisión de pagos aún no asociados.
    db.invoice.findFirst({ where: { workspaceId, ...(reference ? { agreementRef: reference } : {}) }, orderBy: [{ periodStart: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }], select: { status: true } }),
    agreement?.status === "pending" ? checkoutPayment(db, workspaceId, agreement.providerRef) : Promise.resolve(null),
    db.invoice.findFirst({ where: { workspaceId, status: { in: CHECKOUT_PAYMENTS_IN_FLIGHT } }, orderBy: { createdAt: "desc" }, select: { status: true } }),
  ]);
  return { lastPaymentStatus: payment?.status ?? null, checkoutPaymentStatus: processing?.status ?? null, paymentInFlight: CHECKOUT_PAYMENTS_IN_FLIGHT.includes(inFlight?.status ?? "") };
}
