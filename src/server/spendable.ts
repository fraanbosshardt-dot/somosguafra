import { ZERO, type MoneyValue, dec } from "@/lib/money";
import type { OpenItem } from "./ledger";
import { period, periodEnd } from "@/lib/dates";
import { isEstimatedGrain } from "./grain";

// Inicio y Próximos usan todos los pendientes del espacio, sin filtros de la lista.
export function currentSpendable(cash: MoneyValue, items: OpenItem[], currency: string, today: Date) {
  const base = items.filter((o) => o.currency === currency);
  const nextIn = base.filter((o) => o.direction === "RECEIVABLE" && o.dueDate > today && !isEstimatedGrain(o))
    .reduce<OpenItem | undefined>((next, o) => !next || o.dueDate < next.dueDate ? o : next, undefined);
  const until = nextIn?.dueDate ?? periodEnd(period(today));
  return { cash: dec(cash), nextIn, until, ...spendableUntil(cash, base, currency, today, until, !nextIn) };
}

export function spendableUntil(cash: MoneyValue, items: Pick<OpenItem, "direction" | "currency" | "dueDate" | "remaining">[], currency: string, today: Date, until: Date, includesLastDay: boolean) {
  const owed = items.filter((o) => o.currency === currency && o.direction === "PAYABLE" && o.dueDate <= until).reduce((s, o) => s.plus(o.remaining), ZERO);
  const left = dec(cash).minus(owed);
  // Hasta el cobro se presupuesta hasta el día anterior. A fin de mes se incluye también el último día.
  const days = Math.max(1, Math.round((until.getTime() - today.getTime()) / 864e5) + (includesLastDay ? 1 : 0));
  return { owed, left, days, perDay: left.gt(0) ? left.dividedBy(days).round() : ZERO };
}
