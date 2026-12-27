// Mantiene al día los resúmenes que ya cerraron cuando se corrige, borra o devuelve una compra de ese período.
// - Resumen cerrado por Somos Guafra: cambian su total y lo que hay que pagar, y la diferencia sigue al resumen siguiente.
// - Resumen cargado desde el banco: su total manda, así que se compensa la deuda de la tarjeta.
// Solo se aplica la diferencia que produce el cambio: no se recalculan resúmenes viejos.
import type Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import { dec, round2, ZERO, type MoneyValue } from "@/lib/money";
import { period } from "@/lib/dates";
import { loadCard, statementAmount } from "./cards";
import { paidSoFar } from "./ledger";

type Tx = Prisma.TransactionClient;
type Payable = Prisma.ObligationGetPayload<{ include: { payments: true } }>;
export const CARRIED_NOTE = "Lo que faltó pagar pasó al resumen";
const isCarried = (ob: Payable) => ob.status === "CANCELLED" && !!ob.notes?.startsWith(CARRIED_NOTE);
const below = (v: Decimal) => (v.lt(0) ? v : ZERO);

// Saldo a favor que deja un resumen para el siguiente (cero o negativo).
export function creditOf(total: MoneyValue, ob: Payable | null | undefined): Decimal {
  if (!ob) return below(dec(total));
  return ob.status === "CANCELLED" ? ZERO : below(dec(ob.amount).minus(paidSoFar(ob)));
}

export async function keepStatements<T>(tx: Tx, ws: string, accountIds: (string | null | undefined)[], change: () => Promise<T>): Promise<T> {
  const ids = [...new Set(accountIds.filter(Boolean) as string[])];
  const cards = ids.length ? await tx.creditCard.findMany({ where: { workspaceId: ws, accountId: { in: ids }, statements: { some: {} } }, select: { id: true } }) : [];
  if (!cards.length) return change();
  const totals = async (cardId: string) => {
    const card = await loadCard(tx, ws, cardId);
    const map = new Map<string, Decimal>();
    for (const s of card.statements) map.set(s.id, (await statementAmount(tx, card, s.closingDate)).total);
    return { card, map };
  };
  const before = new Map<string, Map<string, Decimal>>();
  for (const c of cards) before.set(c.id, (await totals(c.id)).map);
  const result = await change();
  for (const c of cards) {
    const { card, map } = await totals(c.id);
    let carry = ZERO; // cuánto cambia lo que recibe el resumen siguiente
    for (const s of [...card.statements].sort((a, b) => a.closingDate.getTime() - b.closingDate.getTime())) {
      const own = map.get(s.id)!.minus(before.get(c.id)!.get(s.id) ?? ZERO);
      const p = period(s.closingDate);
      if (s.loaded) {
        if (!own.isZero()) await tx.transaction.create({ data: { workspaceId: ws, accountId: card.accountId!, type: "ADJUSTMENT", direction: own.lt(0) ? "OUT" : "IN", amount: own.abs().toFixed(2), currency: card.currency, description: `Ajuste: el resumen ${p} mantiene el total del banco`, effectiveDate: s.closingDate, economicPeriod: p } });
        carry = ZERO;
        continue;
      }
      const delta = own.plus(carry);
      if (delta.isZero()) { carry = ZERO; continue; }
      const total = round2(dec(s.totalAmount).plus(delta));
      const ob = s.obligationId ? await tx.obligation.findUnique({ where: { id: s.obligationId }, include: { payments: true } }) : null;
      const data = { totalAmount: total.toFixed(2), minimumAmount: (total.gt(0) ? round2(total.times("0.1")) : ZERO).toFixed(2), carriedAmount: dec(s.carriedAmount).plus(carry).toFixed(2) };
      if (!ob) {
        const created = total.gt(0) ? await tx.obligation.create({ data: { workspaceId: ws, direction: "PAYABLE", description: `${card.name} — resumen ${p}`, amount: total.toFixed(2), currency: card.currency, dueDate: s.dueDate, economicPeriod: p, sourceType: "card", sourceId: card.id } }) : null;
        await tx.cardStatement.update({ where: { id: s.id }, data: { ...data, obligationId: created?.id ?? null } });
        carry = below(total).minus(below(dec(s.totalAmount)));
        continue;
      }
      const amount = round2(dec(ob.amount).plus(delta)), paid = paidSoFar(ob);
      if (isCarried(ob)) {
        await tx.obligation.update({ where: { id: ob.id }, data: { amount: amount.toFixed(2) } });
        await tx.cardStatement.update({ where: { id: s.id }, data });
        carry = delta;
        continue;
      }
      if (ob.status === "CANCELLED") { await tx.cardStatement.update({ where: { id: s.id }, data }); carry = ZERO; continue; }
      if (!amount.gt(0) && !ob.payments.length) {
        // No queda nada por pagar: el resumen sigue, sin pendiente, y lo que sobre pasa al siguiente.
        await tx.cardStatement.update({ where: { id: s.id }, data: { ...data, totalAmount: amount.toFixed(2), obligationId: null } });
        await tx.obligation.delete({ where: { id: ob.id } });
        carry = below(amount);
        continue;
      }
      await tx.obligation.update({ where: { id: ob.id }, data: { amount: amount.toFixed(2), status: paid.gte(amount) ? "SETTLED" : paid.gt(0) ? "PARTIAL" : "PENDING" } });
      await tx.cardStatement.update({ where: { id: s.id }, data });
      carry = below(amount.minus(paid)).minus(below(dec(ob.amount).minus(paid)));
    }
  }
  return result;
}
