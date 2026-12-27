import { ZERO, type MoneyValue, dec } from "@/lib/money";
import type { Db, OpenItem } from "./ledger";
import { period, periodEnd } from "@/lib/dates";
import { isEstimatedGrain } from "./grain";
import { projectedCardPayments } from "./cards";
import { projectedItems } from "./recurring";
import type Decimal from "decimal.js";

// Hasta qué cobro se reparte el dinero. Un cobro incierto o chico no corta la cuenta: si lo hiciera, dejaría afuera
// pagos grandes que vencen después. La referencia es el mayor cobro que se repite (o el mayor, si ninguno se repite)
// y vale el primer día que entra al menos la mitad de esa referencia.
export function nextMainIncome(items: OpenItem[], currency: string, today: Date): OpenItem | undefined {
  const sure = items.filter((o) => o.currency === currency && o.direction === "RECEIVABLE" && o.dueDate > today && o.certainty === "CONFIRMED" && !isEstimatedGrain(o));
  const byDay = new Map<number, { total: Decimal; main: OpenItem; repeats: Decimal }>();
  for (const o of sure) {
    const k = o.dueDate.getTime(), d = byDay.get(k);
    const repeats = o.recurringRuleId ? dec(o.remaining) : ZERO;
    if (!d) byDay.set(k, { total: dec(o.remaining), main: o, repeats });
    else byDay.set(k, { total: d.total.plus(o.remaining), main: dec(o.remaining).gt(d.main.remaining) ? o : d.main, repeats: d.repeats.plus(repeats) });
  }
  const days = [...byDay.entries()].sort(([a], [b]) => a - b).map(([, v]) => v);
  const max = (f: (d: (typeof days)[number]) => Decimal) => days.reduce((m, d) => (f(d).gt(m) ? f(d) : m), ZERO);
  const repeated = max((d) => d.repeats);
  const reference = repeated.gt(0) ? repeated : max((d) => d.total);
  return days.find((d) => d.total.times(2).gte(reference))?.main;
}

// Inicio y Próximos usan todos los pendientes del espacio, sin filtros de la lista.
export function currentSpendable(cash: MoneyValue, items: OpenItem[], currency: string, today: Date, upcoming: Commitment[] = []) {
  const base = items.filter((o) => o.currency === currency);
  const nextIn = nextMainIncome(base, currency, today);
  const until = nextIn?.dueDate ?? periodEnd(period(today));
  const extra = upcoming.filter((o) => o.currency === currency && o.dueDate <= until);
  return {
    cash: dec(cash), nextIn, until,
    estimated: extra.reduce((s, o) => s.plus(o.remaining), ZERO), estimatedItems: extra,
    ...spendableUntil(cash, [...base, ...extra], currency, today, until, !nextIn),
  };
}

export function spendableUntil(cash: MoneyValue, items: Pick<OpenItem, "direction" | "currency" | "dueDate" | "remaining">[], currency: string, today: Date, until: Date, includesLastDay: boolean) {
  const owed = items.filter((o) => o.currency === currency && o.direction === "PAYABLE" && o.dueDate <= until).reduce((s, o) => s.plus(o.remaining), ZERO);
  const left = dec(cash).minus(owed);
  // Hasta el cobro se presupuesta hasta el día anterior. A fin de mes se incluye también el último día.
  const days = Math.max(1, Math.round((until.getTime() - today.getTime()) / 864e5) + (includesLastDay ? 1 : 0));
  return { owed, left, days, perDay: left.gt(0) ? left.dividedBy(days).round() : ZERO };
}

// Salidas que ya se sabe que vienen y todavía no son un pendiente: resúmenes de tarjeta sin cerrar, movimientos
// cargados con fecha futura y pagos que se repiten más allá de lo ya generado. Las mismas que suma el Flujo de caja.
export type Commitment = { description: string; dueDate: Date; currency: string; remaining: Decimal; direction: "PAYABLE"; kind: "card" | "dated" | "recurring" };

export async function upcomingCommitments(db: Db, ws: string, today: Date, until: Date): Promise<Commitment[]> {
  const [cards, dated, repeated] = await Promise.all([
    projectedCardPayments(db, ws, today, until),
    futureMovements(db, ws, today, until),
    projectedItems(db, ws, today, until),
  ]);
  return [
    ...cards.map((c) => ({ description: c.description, dueDate: c.date, currency: c.currency, remaining: c.amount, direction: "PAYABLE" as const, kind: "card" as const })),
    ...dated.filter((t) => t.amount.lt(0)).map((t) => ({ description: t.description, dueDate: t.date, currency: t.currency, remaining: t.amount.neg(), direction: "PAYABLE" as const, kind: "dated" as const })),
    ...repeated.filter((p) => p.direction === "PAYABLE").map((p) => ({ description: p.description, dueDate: p.dueDate, currency: p.currency, remaining: p.amount, direction: "PAYABLE" as const, kind: "recurring" as const })),
  ].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
}

// Movimientos ya registrados en cuentas de dinero con fecha posterior a hoy. El saldo de hoy no los incluye.
// Pasar plata entre cuentas de la misma moneda no cambia el total, así que no cuenta.
export async function futureMovements(db: Db, ws: string, today: Date, until: Date) {
  const rows = await db.transaction.findMany({
    where: { workspaceId: ws, effectiveDate: { gt: today, lte: until }, reversalOfId: null, reversedBy: null, account: { active: true, type: { notIn: ["INVESTMENT", "CREDIT_CARD"] } } },
    select: { description: true, effectiveDate: true, amount: true, direction: true, currency: true, transferGroupId: true },
    orderBy: { effectiveDate: "asc" },
  });
  const legs = new Map<string, number>();
  for (const t of rows) if (t.transferGroupId) { const k = `${t.transferGroupId}/${t.currency}`; legs.set(k, (legs.get(k) ?? 0) + 1); }
  return rows.filter((t) => !t.transferGroupId || legs.get(`${t.transferGroupId}/${t.currency}`) === 1)
    .map((t) => ({ description: t.description, date: t.effectiveDate, currency: t.currency, amount: t.direction === "IN" ? dec(t.amount) : dec(t.amount).neg() }));
}

export const aheadLimit = (today: Date) => new Date(today.getTime() + 62 * 864e5);

// El "te queda" de toda la app: Inicio, Próximos pagos y los avisos llaman a esta función.
export async function availableNow(db: Db, ws: string, input: { cash: MoneyValue; open: OpenItem[]; currency: string; today: Date; ahead?: Promise<Commitment[]> }) {
  const { cash, open, currency, today } = input;
  const next = nextMainIncome(open, currency, today);
  const monthEnd = periodEnd(period(today));
  const until = next && next.dueDate > monthEnd ? next.dueDate : monthEnd;
  // "ahead" viene pedido de antes, en paralelo con el resto de la pantalla; si el cobro es más lejano, se vuelve a pedir.
  const upcoming = input.ahead && until <= aheadLimit(today) ? (await input.ahead).filter((x) => x.dueDate <= until) : await upcomingCommitments(db, ws, today, until);
  return { ...currentSpendable(cash, open, currency, today, upcoming), upcoming };
}
