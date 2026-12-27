import type Decimal from "decimal.js";
// Alertas y consejos con reglas fijas sobre los datos del usuario (sin IA externa).
import type { Db } from "./ledger";
import { openObligations, readBalances } from "./ledger";
import { forecast } from "./forecast";
import { upcomingCommitments } from "./spendable";
import { saidNoBills } from "./onboarding";
import { usualSpending } from "./usual-spending";
import { isEstimatedGrain, loadSaleHref } from "./grain";
import { budgetFor, goalsOverview } from "./planning";
import { formatMoney, round2, ZERO } from "@/lib/money";
import { fmtDayMonth, fmtPeriod, period } from "@/lib/dates";

export type Insight = { level: "urgent" | "warn" | "info" | "good"; title: string; detail: string; href: string; kind?: "late" | "bills" };

export async function insights(db: Db, ws: string, currency: string, today: Date, pre?: { open?: Awaited<ReturnType<typeof openObligations>> }): Promise<Insight[]> {
  const out: Insight[] = [];
  const f = (v: Parameters<typeof formatMoney>[0]) => formatMoney(v, currency);
  const byCurrency = (items: { currency: string; remaining: Decimal }[]) => {
    const totals = new Map<string, Decimal>();
    for (const item of items) totals.set(item.currency, (totals.get(item.currency) ?? ZERO).plus(item.remaining));
    return [...totals].sort(([a], [b]) => a.localeCompare(b)).map(([code, amount]) => `${code} ${formatMoney(amount, code)}`).join(" + ");
  };
  const in10 = new Date(today.getTime() + 10 * 864e5);
  const [open, fc, debts, alertCards, b, allGoals, accs, bal, ahead, loaded, usual] = await Promise.all([
    pre?.open ?? openObligations(db, ws, today),
    forecast(db, ws, { currency, today, months: 6 }),
    db.debt.findMany({ where: { workspaceId: ws, status: "ACTIVE", cft: { not: null } }, orderBy: { cft: "desc" }, take: 1 }),
    db.creditCard.count({ where: { workspaceId: ws, active: true, parentId: null, alertPct: { not: null } } }),
    budgetFor(db, ws, period(today), currency, today),
    goalsOverview(db, ws, today),
    db.account.findMany({ where: { workspaceId: ws, active: true, currency, type: { notIn: ["CREDIT_CARD", "INVESTMENT"] } }, select: { id: true } }),
    readBalances(db, ws, today.getTime()),
    upcomingCommitments(db, ws, today, in10),
    // ¿Hay algún gasto cargado? Sin gastos no se puede decir que está todo en orden.
    Promise.all([db.recurringRule.count({ where: { workspaceId: ws, direction: "PAYABLE" } }), db.obligation.count({ where: { workspaceId: ws, direction: "PAYABLE" } }), db.transaction.count({ where: { workspaceId: ws, type: "EXPENSE" } }), db.workspace.findUnique({ where: { id: ws }, select: { modules: true } }).then((w) => (saidNoBills(w?.modules) ? 1 : 0))]).then((n) => n.some((x) => x > 0)),
    usualSpending(db, ws, currency, today),
  ]);
  const late = open.filter((o) => o.overdue && o.direction === "PAYABLE");
  if (late.length) out.push({ level: "urgent", title: `${late.length} ${late.length === 1 ? "pago atrasado" : "pagos atrasados"} por ${byCurrency(late)}`, detail: late.slice(0, 3).map((o) => o.description).join(" · "), href: "/app/proximos", kind: "late" });
  // Una venta de cereal estimada que pasó no es un cobro atrasado: falta cargar la venta.
  const lateGrain = open.filter((o) => o.overdue && isEstimatedGrain(o));
  if (lateGrain.length) out.push({ level: "info", title: lateGrain.length === 1 ? "Falta cargar la venta de cereal estimada" : `Faltan cargar ${lateGrain.length} ventas de cereal estimadas`, detail: "Cargala con quintales y precio para que quede el cobro real.", href: loadSaleHref(lateGrain[0].dueDate) });
  const lateIn = open.filter((o) => o.overdue && o.direction === "RECEIVABLE" && !isEstimatedGrain(o));
  if (lateIn.length) out.push({ level: "warn", title: `${lateIn.length} ${lateIn.length === 1 ? "cobro atrasado" : "cobros atrasados"}`, detail: lateIn.slice(0, 3).map((o) => o.description).join(" · "), href: "/app/proximos", kind: "late" });

  const { rows } = fc;
  const red = rows.filter((r) => r.min.lt(0));
  if (red.length) out.push({ level: "urgent", title: `Tu saldo baja de cero en ${fmtPeriod(red[0].period).toLowerCase()}`, detail: `El punto más bajo es ${f(red[0].min)}. Revisá los pagos de ese mes o mové algún gasto.`, href: "/app/flujo" });
  const neg = rows.filter((r) => r.result.lt(0));
  if (neg.length >= 2) out.push({ level: "warn", title: `${neg.length} de los próximos 6 meses terminan con menos plata`, detail: neg.map((r) => fmtPeriod(r.period)).join(", "), href: "/app/flujo" });

  // ¿Alcanza la plata para lo que vence en los próximos 10 días? (cuentas de dinero en la moneda principal)
  {
    const due = [...open.filter((o) => o.direction === "PAYABLE" && o.currency === currency && o.dueDate <= in10).map((o) => ({ ...o, source: o.source ?? null })), ...ahead.filter((o) => o.currency === currency).map((o) => ({ ...o, source: o.kind }))];
    const need = due.reduce((s, o) => s.plus(o.remaining), ZERO);
    if (need.gt(0)) {
      const cash = accs.reduce((s, a) => s.plus(bal.get(a.id) ?? ZERO), ZERO);
      const heavy = due.filter((o) => o.source === "card" || o.source === "debt");
      if (cash.lt(need)) out.push({ level: "urgent", title: `No te alcanza para lo que vence en los próximos 10 días (hasta el ${fmtDayMonth(in10)}): faltan ${f(need.minus(cash))}`, detail: `Hasta esa fecha vencen ${f(need)}${heavy.length ? ` (incluye ${heavy.map((o) => o.description).slice(0, 2).join(" y ")})` : ""} y en tus cuentas hay ${f(cash)}. Mirá qué podés mover o pagar en parte. Inicio mira hasta tu próximo cobro, por eso el número puede ser otro.`, href: "/app/proximos" });
    }
  }

  const week = new Date(today.getTime() + 7 * 864e5);
  const soon = open.filter((o) => !o.overdue && o.direction === "PAYABLE" && o.dueDate <= week);
  if (soon.length >= 3) out.push({ level: "info", title: `${soon.length} vencimientos en los próximos 7 días`, detail: `Suman ${byCurrency(soon)}.`, href: "/app/proximos" });

  if (debts[0] && Number(debts[0].cft) > 100) out.push({ level: "warn", title: "Tenés una deuda cara", detail: `${debts[0].creditor} tiene un CFT de ${Number(debts[0].cft).toFixed(1).replace(".", ",")}%. Si podés, conviene pagarla primero.`, href: "/app/deudas" });

  // Tarjetas con aviso de uso del límite.
  if (alertCards) {
    const { cardGroups } = await import("./cards");
    for (const g of (await cardGroups(db, ws, today)).filter((x) => x.card.active && x.overAlert)) out.push({ level: "warn", title: `${g.card.name}: usás el ${g.usagePct}% del límite`, detail: `Tu aviso es ${g.card.alertPct}%. Disponible: ${formatMoney(g.available, g.card.currency)}.`, href: `/app/tarjetas/${g.card.id}` });
  }

  const over = b.rows.filter((r) => r.pct != null && r.pct > 100);
  const spentOver = over.filter((r) => r.limit && r.spent.gt(r.limit));
  const plannedOver = over.filter((r) => !spentOver.includes(r));
  if (spentOver.length) out.push({ level: "warn", title: "Superaste el límite de gasto", detail: spentOver.map((r) => r.name).join(" · "), href: "/app/presupuestos" });
  if (plannedOver.length) out.push({ level: "warn", title: "Vas a superar el presupuesto con lo previsto", detail: plannedOver.map((r) => `${r.name}: ${Math.round(r.pct!)}% entre gastado y previsto`).join(" · "), href: "/app/presupuestos" });

  const goals = allGoals.filter((g) => g.onTrack === false);
  if (goals.length) out.push({ level: "info", title: "Objetivos que no llegan a la fecha", detail: goals.map((g) => `${g.goal.name}: necesitás ${formatMoney(g.needed, g.goal.currency)} por mes`).join(" · "), href: "/app/objetivos" });

  if (!out.length && !loaded) out.push({ level: "info", title: "Falta cargar tus gastos", detail: "Agregá alquiler, servicios y otros pagos fijos: sin eso, lo que te queda parece más de lo que es.", href: "/app/recurrentes?nueva=1&tipo=gasto", kind: "bills" });
  else if (!out.length) out.push({ level: "good", title: "Todo en orden", detail: "Según lo que cargaste, no hay atrasos ni meses en rojo en los próximos 6 meses. Revisá que estén todos tus ingresos y gastos.", href: "/app/flujo" });
  // Lo que sobra cada mes, descontando también el gasto de todos los días (salvo lo que ya cubre un presupuesto).
  const next = rows.slice(1, 4), planned = fc.events.filter((e) => e.kind === "budget" && next.some((r) => r.period === period(e.date))).reduce((s, e) => s.minus(e.amount), ZERO).dividedBy(3);
  const everyday = usual && usual.monthly.gt(planned) ? usual.monthly.minus(planned) : ZERO;
  const surplus = round2(next.reduce((s, r) => s.plus(r.result), ZERO).dividedBy(3).minus(everyday));
  if (surplus.gt(0) && loaded) out.push({ level: "good", title: "Capacidad de ahorro", detail: `En promedio te quedarían ${f(surplus)} por mes${everyday.gt(0) ? `, contando ${f(usual!.monthly)} de gasto habitual` : ", sin contar gastos de todos los días que todavía no cargaste"}.`, href: "/app/objetivos" });
  return out;
}
