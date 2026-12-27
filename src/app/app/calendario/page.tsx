import Link from "@/components/app-link";
import type { Metadata } from "next";
import { requireAppContext } from "@/lib/auth/app-context";
import { getDb } from "@/lib/db";
import { remaining } from "@/server/ledger";
import { ZERO, formatMoney } from "@/lib/money";
import { parseDate, validPeriod, addMonths, fmtPeriod, period, periodEnd, periodStart, todayIn } from "@/lib/dates";
import { PageHead, Tabs } from "@/components/page";
import { MonthNavigation } from "@/components/month-navigation";
import { projectedItems } from "@/server/recurring";
import { forecast } from "@/server/forecast";
import { upcomingCommitments } from "@/server/spendable";
import { canUse } from "@/lib/auth/session";
import { projectedAction } from "@/app/actions/modules";

export const metadata: Metadata = { title: "Calendario" };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ mes?: string; dia?: string }> }) {
  const { workspace, plan } = await requireAppContext();
  const today = todayIn(workspace.timezone);
  const sp = await searchParams;
  const p = validPeriod(sp.mes) ? sp.mes! : period(today);
  const from = periodStart(p), to = periodEnd(p);
  const obs = await getDb().obligation.findMany({ where: { workspaceId: workspace.id, dueDate: { gte: from, lte: to }, status: { not: "CANCELLED" } }, orderBy: { dueDate: "asc" }, include: { payments: true } });
  // Proyectados: lo que tus pagos que se repiten van a generar este mes (desde hoy en adelante).
  const proj = to < today ? [] : await projectedItems(getDb(), workspace.id, from > today ? from : today, to);
  const projByDay = new Map<string, typeof proj>();
  for (const p of proj) { const k = p.dueDate.toISOString().slice(0, 10); const group = projByDay.get(k); if (group) group.push(p); else projByDay.set(k, [p]); }
  // Saldo previsto al final de cada día, con la misma proyección del Flujo de caja (sin estimaciones de presupuesto).
  const cur = workspace.baseCurrency, p0 = period(today);
  const ahead = (Number(p.slice(0, 4)) - Number(p0.slice(0, 4))) * 12 + Number(p.slice(5)) - Number(p0.slice(5));
  const daily = await canUse(plan, "flujo5");
  const flow = daily && ahead >= 0 && ahead < 12 ? await forecast(getDb(), workspace.id, { currency: cur, today, months: ahead + 1, certainty: "conf" }) : null;
  const balanceAt = (day: Date) => (flow && day >= today ? flow.events.filter((e) => e.date <= day).reduce((s, e) => s.plus(e.amount), flow.cashNow) : null);
  const moves = new Set((flow?.events ?? []).map((e) => e.date.toISOString().slice(0, 10)));
  // Lo que viene y todavía no es un pendiente: resúmenes de tarjeta sin cerrar y movimientos con fecha futura.
  const coming = (to < today || ahead >= 12 ? [] : await upcomingCommitments(getDb(), workspace.id, today, to)).filter((x) => x.kind !== "recurring" && x.dueDate >= from);
  const comingOn = (k: string) => coming.filter((x) => x.dueDate.toISOString().slice(0, 10) === k);
  // Grilla de lunes a domingo.
  const lead = (from.getUTCDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(from.getTime() + (i - lead) * 864e5));
  const byDay = new Map<string, typeof obs>();
  for (const o of obs) { const k = o.dueDate.toISOString().slice(0, 10); const group = byDay.get(k); if (group) group.push(o); else byDay.set(k, [o]); }
  const weeks = Math.ceil((lead + to.getUTCDate()) / 7);
  // Día elegido (al tocar un número): su lista va debajo. Por defecto, hoy si está en este mes.
  const todayKey = today.toISOString().slice(0, 10);
  const sel = parseDate(sp.dia) && sp.dia!.startsWith(p) ? sp.dia! : todayKey.startsWith(p) ? todayKey : null;
  const selItems = sel ? byDay.get(sel) ?? [] : [];
  const selProj = sel ? projByDay.get(sel) ?? [] : [];
  const selComing = sel ? comingOn(sel) : [], selCount = selItems.length + selProj.length + selComing.length;
  const selDate = sel ? new Date(`${sel}T00:00:00Z`) : null;
  const totals = new Map<string, {incoming: typeof ZERO; outgoing: typeof ZERO}>();
  for (const item of [...selItems.filter(o => o.status !== "SETTLED").map(o => ({currency:o.currency,direction:o.direction,amount:remaining(o)})),...selProj,...selComing.map(x => ({currency:x.currency,direction:x.direction,amount:x.remaining}))]) {
    const value = totals.get(item.currency) ?? {incoming:ZERO,outgoing:ZERO};
    if (item.direction === "RECEIVABLE") value.incoming=value.incoming.plus(item.amount); else value.outgoing=value.outgoing.plus(item.amount);
    totals.set(item.currency,value);
  }
  return (
    <>
      <PageHead crumb="Pagos y deudas" title="Calendario" desc="Tocá un día para ver qué vence y registrar el pago o el cobro."
        toolbar={<MonthNavigation month={p} previous={`/app/calendario?mes=${addMonths(p, -1)}`} next={`/app/calendario?mes=${addMonths(p, 1)}`} />} />
      <Tabs current="cal" items={[{ key: "lista", label: "Lista", href: "/app/proximos" }, { key: "cal", label: "Calendario", href: "/app/calendario" }]} />
      <div className="calendar-layout">
      <div className="legend"><span><i style={{ background: "var(--green)" }} />Cobros</span><span><i style={{ background: "var(--ink)" }} />Pagos</span><span><i style={{ background: "var(--red)" }} />Atrasados</span><span><i style={{ background: "var(--line-2)" }} />Ya pagados</span><span><i style={{ background: "transparent", border: "1px dashed var(--line-2)" }} />Proyectados (se repiten)</span></div>
      <div className="tw" style={{ margin: 0, padding: 0 }}>
        <div className="cal cal-real">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div className="hd" key={d}>{d}</div>)}
          {days.slice(0, weeks * 7).map((d) => {
            const k = d.toISOString().slice(0, 10), items = byDay.get(k) ?? [], pitems = projByDay.get(k) ?? [], citems = comingOn(k);
            const out = d.getUTCMonth() !== from.getUTCMonth();
            return (
              <div key={k} className={`d ${out ? "out" : ""} ${k === todayKey ? "today" : ""} ${k === sel ? "sel" : ""}`}>
                {out ? <span className="dn">{d.getUTCDate()}</span> : <Link className="dn" href={`/app/calendario?mes=${p}&dia=${k}`} scroll={false} aria-label={`Ver el ${d.getUTCDate()}`} aria-current={k === sel ? "date" : undefined}>{d.getUTCDate()}</Link>}
                {items.slice(0, 3).map((o) => {
                  const settled = o.status === "SETTLED", late = !settled && o.dueDate < today;
                  const cls = settled ? "ev done" : late ? "ev late" : o.direction === "RECEIVABLE" ? "ev in" : "ev out";
                  const label = `${o.description} · ${formatMoney(o.amount, o.currency)}`;
                  return settled ? <span key={o.id} className={cls} title={label}>✓ {o.description}</span> : <Link key={o.id} className={cls} href={`/app/proximos/${o.id}`} title={label}>{o.description}</Link>;
                })}
                {pitems.slice(0, Math.max(0, 3 - items.length)).map((p) => (
                  <form key={`${p.ruleId}${k}`} action={projectedAction} className="ev-form">
                    <input type="hidden" name="ruleId" value={p.ruleId} /><input type="hidden" name="occurrence" value={p.occurrence.toISOString().slice(0, 10)} /><input type="hidden" name="do" value="pagar" />
                    <button type="submit" className={`ev proj ${p.direction === "RECEIVABLE" ? "in" : "out"}`} title={`Proyectado · ${p.description} · ${formatMoney(p.amount, p.currency)}`}>{p.description}</button>
                  </form>
                ))}
                {citems.slice(0, Math.max(0, 3 - items.length - pitems.length)).map((x, i) => <span key={`c${i}`} className="ev proj out" title={`${x.description} · ${formatMoney(x.remaining, x.currency)}`}>{x.description}</span>)}
                {!out && (k === todayKey || moves.has(k)) && (() => { const b = balanceAt(d); return b && <small className={`cal-bal num ${b.isNegative() ? "neg" : ""}`} title="Saldo previsto al final del día">{formatMoney(b.round(), cur)}</small>; })()}
                {items.length + pitems.length + citems.length > 3 && <small className="mut">+{items.length + pitems.length + citems.length - 3} más</small>}
              </div>
            );
          })}
        </div>
      </div>
      {!obs.length && !proj.length && !coming.length && <div className="empty">No hay pagos ni cobros este mes.</div>}
      {selDate && (
        <div className="card cal-day">
          <div className="chead"><h3>{selDate.getUTCDate()} de {fmtPeriod(p).split(" ")[0].toLowerCase()}</h3><span className="sub">{selCount ? `${selCount} ${selCount === 1 ? "pago o cobro" : "pagos y cobros"}` : "Nada para este día"}</span></div>
          {(() => { const b = balanceAt(selDate); return b ? <p className="cal-day-bal">Saldo previsto al final del día: <b className={`num ${b.isNegative() ? "neg" : ""}`}>{formatMoney(b, cur)}</b></p> : !daily && selDate >= today ? <p className="sub">Con Pro ves también con cuánta plata terminás ese día. <Link className="lnk" href="/app/configuracion?tab=plan">Ver Pro</Link></p> : null; })()}
          {[...totals].map(([currency,t]) => <p className="sub" key={currency}>{currency} · Por cobrar: {formatMoney(t.incoming,currency)} · Por pagar: {formatMoney(t.outgoing,currency)}</p>)}
          {selCount > 0 && <div className="list">
            {selComing.map((x, i) => (
              <div className="li" key={`c${i}`}><div className="grow"><div className="t">{x.description}</div><div className="s">{x.kind === "card" ? "Todavía no cerró: es lo que llevás gastado" : "Ya registrado, con esta fecha"}</div></div><b className="num neg">−{formatMoney(x.remaining, x.currency)}</b></div>
            ))}
            {selItems.map((o) => {
              const settled = o.status === "SETTLED", rec = o.direction === "RECEIVABLE";
              return (
                <div className="li" key={o.id}>
                  <div className="grow"><div className="t">{o.description}</div><div className="s">{settled ? (rec ? "Cobrado" : "Pagado") : o.dueDate < today ? <span className="neg">Atrasado</span> : rec ? "A cobrar" : "A pagar"}</div></div>
                  <b className={`num ${rec ? "pos" : "neg"}`}>{rec ? "+" : "−"}{formatMoney(settled ? o.amount : remaining(o), o.currency)}</b>
                  {!settled && <Link className="btn sm" href={`/app/proximos/${o.id}`}>{rec ? "Cobrar" : "Pagar"}</Link>}
                </div>
              );
            })}
            {selProj.map((x) => (
              <div className="li proj" key={x.ruleId}>
                <div className="grow"><div className="t">{x.description}</div><div className="s">Proyectado · se repite</div></div>
                <b className={`num ${x.direction === "RECEIVABLE" ? "pos" : "neg"}`}>{x.direction === "RECEIVABLE" ? "+" : "−"}{formatMoney(x.amount, x.currency)}</b>
                <form action={projectedAction}><input type="hidden" name="ruleId" value={x.ruleId} /><input type="hidden" name="occurrence" value={x.occurrence.toISOString().slice(0, 10)} /><input type="hidden" name="do" value="pagar" /><button className="btn sm" type="submit">{x.direction === "RECEIVABLE" ? "Cobrar" : "Pagar"}</button></form>
              </div>
            ))}
          </div>}
        </div>
      )}
      </div>
    </>
  );
}
