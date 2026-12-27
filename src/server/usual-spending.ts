// Gasto habitual: lo que se va todos los meses sin estar programado (súper, salidas, nafta).
// Sale de los últimos 3 meses completos con gastos cargados. No crea movimientos: es solo una estimación.
import type Decimal from "decimal.js";
import type { Db } from "./ledger";
import type { FlowEvent } from "./forecast";
import { allocate, dec, round2, ZERO } from "@/lib/money";
import { addMonths, period, periodEnd, periodStart } from "@/lib/dates";

export type Usual = { monthly: Decimal; months: number; spentNow: Decimal };

export async function usualSpending(db: Db, ws: string, currency: string, today: Date): Promise<Usual | null> {
  const p0 = period(today), months = [3, 2, 1].map((k) => addMonths(p0, -k));
  const [rows, rules, plans] = await Promise.all([
    db.transaction.findMany({
      where: { workspaceId: ws, currency, type: "EXPENSE", obligationId: null, reversalOfId: null, reversedBy: null, effectiveDate: { gte: periodStart(months[0]), lte: today } },
      select: { id: true, amount: true, direction: true, description: true, effectiveDate: true, idempotencyKey: true, notes: true },
    }),
    db.recurringRule.findMany({ where: { workspaceId: ws, currency, direction: "PAYABLE" }, select: { description: true } }),
    db.installmentPlan.findMany({ where: { card: { workspaceId: ws }, transactionId: { not: null } }, select: { transactionId: true } }),
  ]);
  // Lo que ya está en la proyección por otro lado no se cuenta dos veces: pagos que se repiten, compras en cuotas,
  // suscripciones y cargos de la tarjeta, y resúmenes cargados como un solo gasto.
  const programmed = new Set(rules.map((r) => r.description.trim().toLowerCase()));
  const inPlan = new Set(plans.map((p) => p.transactionId));
  const totals = new Map<string, Decimal>();
  for (const t of rows) {
    if (inPlan.has(t.id) || programmed.has(t.description.trim().toLowerCase())) continue;
    if (/^(sub|cardfee|cardint):/.test(t.idempotencyKey ?? "") || t.notes === "Total del resumen (modo simple)") continue;
    const p = period(t.effectiveDate), v = t.direction === "OUT" ? dec(t.amount) : dec(t.amount).neg();
    totals.set(p, (totals.get(p) ?? ZERO).plus(v));
  }
  const full = months.map((p) => totals.get(p)).filter((v): v is Decimal => !!v && v.gt(0)).sort((a, b) => a.comparedTo(b));
  if (!full.length) return null;
  // Con 3 meses, el del medio: un gasto extraordinario no infla la estimación.
  const monthly = full.length === 3 ? full[1] : full.reduce((s, v) => s.plus(v), ZERO).dividedBy(full.length);
  const now = totals.get(p0) ?? ZERO;
  return { monthly: round2(monthly), months: full.length, spentNow: now.gt(0) ? now : ZERO };
}

// Reparte el gasto habitual en cuatro partes por mes. Este mes, solo lo que falta. Lo que ya cubre un presupuesto se descuenta.
export function usualEvents(usual: Usual, known: FlowEvent[], today: Date, months: number): FlowEvent[] {
  const p0 = period(today), out: FlowEvent[] = [];
  for (let m = 0; m < months; m++) {
    const p = addMonths(p0, m), start = periodStart(p);
    const budget = known.filter((e) => e.kind === "budget" && period(e.date) === p).reduce((s, e) => s.minus(e.amount), ZERO);
    const rest = usual.monthly.minus(m === 0 ? usual.spentNow : ZERO).minus(budget);
    if (!rest.gt(0)) continue;
    const dates = [7, 14, 21, 28].map((d) => new Date(start.getTime() + (d - 1) * 864e5)).filter((d) => d > today);
    if (!dates.length) dates.push(periodEnd(p));
    for (const [k, part] of allocate(rest, dates.length).entries()) out.push({ date: dates[k], amount: part.neg(), description: "Gasto habitual (estimado)", kind: "usual", certainty: "PROBABLE" });
  }
  return out;
}
