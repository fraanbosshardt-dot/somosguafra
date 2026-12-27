import Link from "@/components/app-link";
import type { Metadata } from "next";
import { canUse } from "@/lib/auth/session";
import { requireAppContext } from "@/lib/auth/app-context";
import { getDb } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { fmtDate, isoDate, todayIn } from "@/lib/dates";
import { applyWeekend, occurrences } from "@/server/recurring";
import { Empty, PageHead, SettingsFrame } from "@/components/page";
import { ActionForm, OnceButton, Submit } from "@/components/forms";
import { EditPanel } from "@/components/edit-panel";
import { recurringSuggestions } from "@/server/recurring-suggestions";
import { programSuggestionAction, createRuleAction, deleteRuleAction, endRuleAction, pauseRuleAction, saveRuleAction } from "@/app/actions/modules";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { ListSearch } from "@/components/list-search";
import { searchText } from "@/lib/search-text";

export const metadata: Metadata = { title: "Pagos que se repiten" };

const FREQ: Record<string, string> = { DAILY: "Todos los días", WEEKLY: "Cada semana", BIWEEKLY: "Cada 2 semanas", MONTHLY: "Todos los meses", BIMONTHLY: "Cada 2 meses", QUARTERLY: "Cada 3 meses", SEMIANNUAL: "Cada 6 meses", ANNUAL: "Una vez por año", CUSTOM: "Personalizada" };
const MONTHLY_LIKE = ["MONTHLY", "BIMONTHLY", "QUARTERLY", "SEMIANNUAL", "ANNUAL"];

export default async function Rules({ searchParams }: { searchParams: Promise<{ nueva?: string; borrada?: string; terminada?: string; tipo?: string }> }) {
  const { workspace, plan } = await requireAppContext();
  const hasCosts = await canUse(plan, "informes");
  const sp = await searchParams as { nueva?: string; borrada?: string; terminada?: string; guardada?: string; tipo?: string };
  const db = getDb();
  const today = todayIn(workspace.timezone);
  const [all, accounts, cats] = await Promise.all([
    db.recurringRule.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: "desc" } }),
    db.account.findMany({ where: { workspaceId: workspace.id, active: true, type: { not: "CREDIT_CARD" } }, select: { id: true, name: true, currency: true } }),
    db.category.findMany({ where: { workspaceId: workspace.id }, orderBy: { name: "asc" } }),
  ]);
  // Activas: sin fin o con fin en el futuro. Terminadas: fin hoy o antes (salvo las que se reemplazaron por una versión nueva).
  const replaced = new Set(all.map((r) => r.previousVersionId).filter(Boolean));
  const rules = all.filter((r) => !r.endDate || r.endDate > today);
  const ended = all.filter((r) => r.endDate && r.endDate <= today && !replaced.has(r.id));
  const open = sp.nueva === "1" || rules.length === 0;
  const ideas = await recurringSuggestions(db, workspace.id, today);
  // "Próxima": la primera fecha desde hoy que todavía no se pagó, cobró ni canceló.
  const done = await db.obligation.findMany({ where: { workspaceId: workspace.id, recurringRuleId: { in: rules.map((r) => r.id) }, occurrenceDate: { gte: today }, OR: [{ status: { in: ["SETTLED", "CANCELLED"] } }, { payments: { some: {} } }] }, select: { recurringRuleId: true, occurrenceDate: true } });
  const doneKey = new Set(done.map((o) => `${o.recurringRuleId}|${o.occurrenceDate?.toISOString().slice(0, 10)}`));
  const nextFor = (r: (typeof all)[number]) => {
    if (r.pausedAt) return null;
    const d = occurrences(r, today, new Date(today.getTime() + 800 * 864e5)).find((x) => !doneKey.has(`${r.id}|${x.toISOString().slice(0, 10)}`));
    return d ? applyWeekend(d, r.weekendRule) : null;
  };
  const nextOf = new Map(rules.map((r) => [r.id, nextFor(r)]));
  // Ordenadas por la próxima fecha: lo que viene primero, arriba.
  rules.sort((a, b) => (nextOf.get(a.id)?.getTime() ?? Infinity) - (nextOf.get(b.id)?.getTime() ?? Infinity));

  const row = (r: (typeof all)[number], active: boolean) => {
    const next = active ? nextOf.get(r.id) ?? null : null;
    return (
      <div className="li" key={r.id} style={{ flexWrap: "wrap" }} data-q={searchText(r.description, FREQ[r.frequency], r.direction === "RECEIVABLE" ? "cobro ingreso" : "pago gasto", r.amount.toString())}>
        <div className="grow" style={{ minWidth: 200 }}>
          <div className="t recurring-name">{r.description} {r.pausedAt && <span className="pill">Pausada</span>}{!active && <span className="pill">Terminada</span>}</div>
          <div className="s">{FREQ[r.frequency]}{r.dayOfMonth ? ` · día ${r.dayOfMonth}` : ""}{r.variableAmount ? " · importe variable" : ""}{next ? ` · próxima: ${fmtDate(next)}` : ""}{r.endDate ? ` · ${active ? "hasta" : "terminó el"} ${fmtDate(r.endDate)}` : " · sin fecha de fin"}</div>
        </div>
        <b className={`num ${r.direction === "RECEIVABLE" ? "pos" : ""}`}>{formatMoney(r.direction === "RECEIVABLE" ? r.amount : r.amount.neg(), r.currency, { sign: true })}</b>
        <div className="recurring-edit-action"><EditPanel title={r.description} label={active ? "Editar" : "Opciones"}>
          <div className="rule-opts">
            {active && (
              <>
                <ActionForm action={saveRuleAction} id={`rule-${r.id}`} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
                  <input type="hidden" name="id" value={r.id} />
                  <section>
                    <h4>Datos de esta regla</h4>
                    <p className="sub">Los cambios se aplican desde la fecha que elijas. Reemplazan únicamente los pendientes sin confirmar desde esa fecha; lo ya pagado o cobrado se conserva. Revisá tipo, cuenta e importe antes de guardar.</p>
                    <div className="frow"><label className="field">Tipo<select name="direction" defaultValue={r.direction}><option value="PAYABLE">Gasto (pago)</option><option value="RECEIVABLE">Ingreso (cobro)</option></select></label><label className="field">Concepto<input name="description" required maxLength={160} defaultValue={r.description} /></label></div>
                    <div className="frow"><label className="field">Cuenta ({r.currency})<select name="accountId" defaultValue={r.accountId ?? ""}><option value="">Sin cuenta asignada</option>{r.accountId && !accounts.some(a => a.id === r.accountId) && <option value={r.accountId}>Cuenta actual (inactiva)</option>}{accounts.filter(a => a.currency === r.currency).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label><label className="field">Categoría<select name="categoryId" defaultValue={r.categoryId ?? ""}><option value="">Sin categoría</option>{cats.map(c => <option key={c.id} value={c.id}>{c.name} · {c.kind === "INCOME" ? "ingreso" : "gasto"}</option>)}</select></label></div>
                    <div className="frow" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
                      <label className="field" style={{ flex: "1 1 140px" }}>Importe<input name="amount" inputMode="decimal" defaultValue={r.amount.toFixed(2).replace(".", ",")} /></label>
                      {MONTHLY_LIKE.includes(r.frequency) && <label className="field" style={{ flex: "0 1 120px" }}>Día del mes<input name="dayOfMonth" inputMode="numeric" defaultValue={r.dayOfMonth ?? r.startDate.getUTCDate()} /></label>}
                      <label className="field" style={{ flex: "1 1 150px" }}>Desde<input name="from" type="date" defaultValue={isoDate(next ?? today)} /></label>
                    </div>
                  </section>
                  <section>
                    <h4>Hasta cuándo se repite</h4>
                    <label className="field" style={{ maxWidth: 260 }}>Hasta (vacío = sin fin)<input name="endDate" type="date" defaultValue={r.endDate ? isoDate(r.endDate) : ""} /></label>
                  </section>
                </ActionForm>
                <section>
                  <h4>Pausar o terminar</h4>
                  <p className="sub"><b>Pausar</b>: deja de aparecer hasta que la reanudes. <b>Terminar</b>: deja de repetirse desde hoy y pasa a "Terminadas"; lo que ya pagaste o cobraste queda igual.</p>
                  <div className="acts">
                    <form action={pauseRuleAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="pause" value={r.pausedAt ? "0" : "1"} /><button className="btn sm" type="submit">{r.pausedAt ? "Reanudar" : "Pausar"}</button></form>
                    <form action={endRuleAction}><input type="hidden" name="id" value={r.id} /><ConfirmSubmit question={`¿Terminar "${r.description}" desde hoy?`} yes="Sí, terminar">Terminar desde hoy</ConfirmSubmit></form>
                  </div>
                </section>
              </>
            )}
            <details className="more edit-danger"><summary>Borrar esta regla</summary>
              <p className="sub">Se borra la regla y sus próximos pendientes. Lo que ya pagaste o cobraste queda en tus movimientos.</p>
              <form action={deleteRuleAction}><input type="hidden" name="id" value={r.id} /><ConfirmSubmit className="btn sm danger" question={`¿Borrar "${r.description}" y sus próximos pendientes?`} yes="Sí, borrar">Borrar "{r.description}"</ConfirmSubmit></form>
            </details>
            <div className="rule-close">{active && <button className="btn pri sm" type="submit" form={`rule-${r.id}`}>Guardar cambios</button>}</div>
          </div>
        </EditPanel></div>
      </div>
    );
  };

  return (
    <>
      <PageHead crumb="Configuración" title="Pagos y cobros que se repiten" desc="Programá tus compromisos habituales. Se proyectan a futuro y los confirmás cuando ocurren." />
      <SettingsFrame current="recurrentes">
      <div className="acts"><Link className="btn" href="/app/recurrentes/costos">Costo de mis servicios {!hasCosts && <span className="pill">Pro</span>}</Link></div>
      {sp.borrada && <p className="notice g" role="status">Listo, se borró. Lo ya pagado o cobrado quedó en tus movimientos.</p>}
      {sp.guardada && <p className="notice g" role="status">Listo, se guardaron los cambios. Lo anterior quedó como estaba.</p>}
      {sp.terminada && <p className="notice g" role="status">Listo, dejó de repetirse desde hoy. La ves abajo, en Terminadas.</p>}
      {ideas.length > 0 && (
        <div className="card">
          <div className="chead"><div><h3>Parece que se repiten</h3><p className="sub">Los cargaste a mano varios meses seguidos. Si los programás, se descuentan solos de lo que te queda.</p></div></div>
          <div className="list">{ideas.map((x) => (
            <div className="li" key={x.id} style={{ flexWrap: "wrap" }}>
              <div className="grow" style={{ minWidth: 180 }}><div className="t">{x.description}</div><div className="s">{x.months} meses seguidos · cerca del día {x.day} · próxima: {fmtDate(x.next)}</div></div>
              <b className={`num ${x.direction === "RECEIVABLE" ? "pos" : ""}`}>{formatMoney(x.direction === "RECEIVABLE" ? x.amount : x.amount.neg(), x.currency, { sign: true })}</b>
              <form action={programSuggestionAction}><input type="hidden" name="id" value={x.id} /><OnceButton>Programar</OnceButton></form>
            </div>
          ))}</div>
        </div>
      )}
      <div id="rec-list" style={{ display: "contents" }}>
      {all.length > 0 && <ListSearch scope="rec-list" placeholder="Buscar un pago que se repite: alquiler, sueldo, luz…" label="Buscar en pagos que se repiten" />}
      <div className="card">
        {rules.length ? <div className="list">{rules.map((r) => row(r, true))}</div> : <Empty>Todavía no tenés pagos que se repiten. Creá el primero abajo.</Empty>}
      </div>
      <div className="card">
        <details className="more" open={open}>
          <summary>+ Nuevo pago o cobro que se repite</summary><p className="sub">Ingreso: dinero que recibís. Gasto: dinero que pagás. Son importes esperados; los confirmás cuando ocurren.</p>
          <ActionForm action={createRuleAction} style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 10, maxWidth: 640 }}>
            <div className="frow"><label className="field">Tipo<select name="direction" defaultValue={sp.tipo === "ingreso" ? "RECEIVABLE" : "PAYABLE"}><option value="PAYABLE">Gasto (pago)</option><option value="RECEIVABLE">Ingreso (cobro)</option></select></label><label className="field">Concepto<input name="description" placeholder="Ej.: Expensas, Venta de soja" /></label></div>
            <div className="frow"><label className="field">Importe<input name="amount" inputMode="decimal" placeholder="0,00" /></label><label className="field">Cuenta<select name="accountId">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></label></div>
            <div className="frow"><label className="field">Frecuencia<select name="frequency" defaultValue="MONTHLY">{Object.entries(FREQ).filter(([k]) => k !== "CUSTOM").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label><label className="field">Primera vez<input name="startDate" type="date" defaultValue={isoDate(today)} /></label></div>
            <div className="frow"><label className="field">Hasta (opcional)<input name="endDate" type="date" /></label><label className="field">Categoría<select name="categoryId" defaultValue=""><option value="">Sin categoría</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.kind === "INCOME" ? "ingreso" : "gasto"}</option>)}</select></label></div>
            <details className="more"><summary>Más opciones</summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8 }}>
                <div className="frow"><label className="field">Día del mes (opcional)<input name="dayOfMonth" inputMode="numeric" placeholder="Ej.: 10" /></label><label className="field">Si cae sábado o domingo<select name="weekendRule" defaultValue="NONE"><option value="NONE">Dejar la fecha</option><option value="NEXT_BUSINESS_DAY">Pasar al lunes</option><option value="PREVIOUS_BUSINESS_DAY">Adelantar al viernes</option></select></label></div>
                <div className="frow"><label className="field">Aumento programado (%)<input name="increasePct" inputMode="decimal" placeholder="Ej.: 6" /></label><label className="field">Cada cuántos meses<input name="increaseEvery" inputMode="numeric" placeholder="Ej.: 3" /></label></div>
                <label className="simtg"><input type="checkbox" name="variable" /><span>El importe cambia cada vez (por ejemplo, una cosecha)</span></label>
              </div>
            </details>
            <div><Submit>Crear</Submit></div>
          </ActionForm>
        </details>
      </div>
      {ended.length > 0 && (
        <div className="card">
          <details className="more" data-group=""><summary>Terminadas ({ended.length})</summary>
            <div className="list" style={{ marginTop: 8 }}>{ended.map((r) => row(r, false))}</div>
          </details>
        </div>
      )}
      </div>
    </SettingsFrame>
    </>
  );
}
