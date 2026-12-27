import Link from "@/components/app-link";
import type { Metadata } from "next";
import { requireAppContext } from "@/lib/auth/app-context";
import { getDb } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { dec, formatMoney, ZERO } from "@/lib/money";
import { parseDate, validPeriod, addMonths, fmtPeriod, period, periodEnd, periodStart, todayIn } from "@/lib/dates";
import { PageHead } from "@/components/page";
import { MonthNavigation } from "@/components/month-navigation";
import { categoryIcon, ICON_TONE } from "@/lib/category-icon";
import { Icon, type IconName } from "@/components/icons";
import { ActionForm, Submit } from "@/components/forms";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { bulkMovementsAction } from "@/app/actions/app";
import { SelectAll } from "./select-all";

export const metadata: Metadata = { title: "Movimientos" };
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const TYPE_LABEL: Record<string, string> = { TRANSFER: "Transferencia", ADJUSTMENT: "Corrección de saldo", DEBT_PAYMENT: "Cuota de deuda", CARD_PAYMENT: "Pago de tarjeta", INVESTMENT: "Inversión", DEBT_DISBURSEMENT: "Préstamo recibido" };

export default async function Movements({ searchParams }: { searchParams: Promise<{ mes?: string; tipo?: string; q?: string; categoria?: string; desde?: string; hasta?: string; n?: string; guardado?: string; borrado?: string; unido?: string; elegir?: string }> }) {
  const { workspace } = await requireAppContext();
  const sp = await searchParams;
  const p = validPeriod(sp.mes) ? sp.mes! : period(todayIn(workspace.timezone));
  const tipo = ["INCOME", "EXPENSE", "TRANSFER"].includes(sp.tipo ?? "") ? sp.tipo! : "ALL";
  const q = (sp.q ?? "").trim().toLowerCase();
  const categoryId = (sp.categoria ?? "").slice(0, 100);
  const uncategorized = categoryId === "sin-categoria";
  // Rango libre: desde y hasta (si están, reemplazan al mes).
  const iso = (v?: string) => parseDate(v);
  let from = iso(sp.desde), to = iso(sp.hasta);
  if (from && to && from > to) [from, to] = [to, from];
  const ranged = !!(from || to);
  // La lista viene filtrada y de a 200 desde la base ("Ver más" suma 200). Los totales se calculan en la base, siempre exactos.
  const showN = Math.min(5000, Math.max(200, Number(sp.n) || 200));
  const fmtD = (d: Date) => `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
  const rangeLabel = ranged ? (from && to ? `Del ${fmtD(from)} al ${fmtD(to)}` : from ? `Desde el ${fmtD(from)}` : `Hasta el ${fmtD(to!)}`) : "";
  const when = ranged ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : { gte: periodStart(p), lte: periodEnd(p) };
  const byType: Prisma.TransactionWhereInput = tipo === "ALL" ? { NOT: { type: "TRANSFER", direction: "IN" } } : tipo === "TRANSFER" ? { type: "TRANSFER", direction: "OUT" } : { type: tipo as "INCOME" | "EXPENSE" };
  const text = (v: string) => ({ contains: v, mode: "insensitive" as const });
  const where: Prisma.TransactionWhereInput = {
    workspaceId: workspace.id, ...(!ranged && uncategorized ? { economicPeriod: p } : { effectiveDate: when }), ...byType,
    ...(uncategorized ? { categoryId: null, AND: [{ type: { in: ["INCOME", "EXPENSE"] } }] } : categoryId ? { AND: [{ OR: [{ categoryId }, { category: { parentId: categoryId } }] }] } : {}),
    ...(q ? { OR: [{ description: text(q) }, { category: { name: text(q) } }, { account: { name: text(q) } }] } : {}),
  };
  const cur = workspace.baseCurrency;
  const db = getDb();
  const [list, total, sums, filterCategories] = await Promise.all([
    db.transaction.findMany({ where, include: { account: { select: { name: true, currency: true } }, category: { select: { name: true } }, reversedBy: { select: { id: true } } }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }], take: showN }),
    db.transaction.count({ where }),
    db.transaction.groupBy({ by: ["type", "direction"], where: { AND: [where, { currency: cur, reversalOfId: null, reversedBy: null, type: { in: ["INCOME", "EXPENSE", "DEBT_PAYMENT"] } }] }, _sum: { amount: true } }),
    db.category.findMany({ where: { workspaceId: workspace.id }, select: { id: true, name: true, parentId: true, archived: true }, orderBy: { name: "asc" } }),
  ]);
  const rangeQ: Record<string, string> = ranged ? { ...(sp.desde ? { desde: sp.desde } : {}), ...(sp.hasta ? { hasta: sp.hasta } : {}) } : { mes: p };
  const link = (o: Record<string, string>) => `/app/movimientos?${new URLSearchParams({ ...rangeQ, ...(categoryId ? { categoria: categoryId } : {}), ...(tipo !== "ALL" ? { tipo } : {}), ...(q ? { q } : {}), ...o })}`;
  const sum = (types: string[], dir: "IN" | "OUT") => sums.filter((x) => types.includes(x.type)).reduce((s, x) => { const v = dec(x._sum.amount ?? 0); return x.direction === dir ? s.plus(v) : s.minus(v); }, ZERO);
  const inc = sum(["INCOME"], "IN");
  const out = sum(["EXPENSE", "DEBT_PAYMENT"], "OUT");
  const rows = list;
  // Modo "Elegir varios": casillas en cada movimiento y una barra para cambiar la categoría o eliminar.
  const sel = sp.elegir === "1";
  const catRows = sel ? await db.category.findMany({ where: { workspaceId: workspace.id, archived: false }, orderBy: [{ kind: "asc" }, { parentId: "asc" }, { name: "asc" }] }) : [];
  const cats = catRows.filter((c) => !c.parentId).flatMap((p) => [{ id: p.id, kind: p.kind, label: p.name }, ...catRows.filter((c) => c.parentId === p.id).map((c) => ({ id: c.id, kind: c.kind, label: `${p.name} › ${c.name}` }))]);
  const visible = list;
  const byDay = new Map<string, typeof rows>();
  for (const t of visible) { const k = t.effectiveDate.toISOString().slice(0, 10); const group = byDay.get(k); if (group) group.push(t); else byDay.set(k, [t]); }

  return (
    <>
      <PageHead crumb="Mi dinero" title="Movimientos" desc="Lo que ya entró y salió de tus cuentas. Lo que falta está en Próximos pagos y cobros." actions={<><Link className="btn" href="/app/resumen">Resumen del mes</Link><Link className="btn" href="/app/movimientos/preferencias">Favoritos y reglas</Link></>} />
      {uncategorized && <p className="notice">Ingresos y gastos sin categoría{!ranged ? ` del mes económico ${fmtPeriod(p).toLowerCase()}` : " en estas fechas"}. <Link className="lnk" href={`/app/movimientos?mes=${p}`}>Ver todos</Link></p>}
      {sp.borrado && <p className="notice g" role="status">Listo, eliminamos el movimiento. El saldo de la cuenta volvió a como estaba.</p>}
      {sp.guardado && <div className="notice g" role="status"><span>{sp.unido ? "Listo. Ya figuraba como pendiente en Próximos pagos, así que lo marcamos como cobrado o pagado con este importe (no queda duplicado)." : "Listo, quedó guardado."}</span><span className="acts" style={{ marginLeft: "auto" }}><Link className="btn sm" href="/app/movimientos/nuevo">+ Cargar otro</Link>{/^[a-z0-9]{20,}$/.test(sp.guardado) && <Link className="btn sm" href={`/app/movimientos/${sp.guardado}`}>Ver o corregir</Link>}</span></div>}
      <section className="movements-toolbar" aria-label="Filtrar movimientos">
        <div className="movements-filter-row">
        {ranged ? (
          <div className="acts" style={{ alignItems: "center" }}><b style={{ fontSize: 18, fontWeight: 400 }}>{rangeLabel}</b><Link className="btn sm" href={`/app/movimientos?${new URLSearchParams({mes:p,...(categoryId ? {categoria:categoryId} : {}),...(tipo !== "ALL" ? {tipo} : {}),...(q ? {q} : {})})}`}>Volver al mes</Link></div>
        ) : (
          <MonthNavigation month={p} previous={link({ mes: addMonths(p, -1) })} next={link({ mes: addMonths(p, 1) })} />
        )}
          <form className="movements-filter-form" method="get">
            {Object.entries(rangeQ).map(([k,v]) => <input key={k} type="hidden" name={k} value={v} />)}
            {tipo !== "ALL" && <input type="hidden" name="tipo" value={tipo} />}
            <label className="field movements-search-field">Buscar<span className="search"><Icon name="search" /><input type="search" name="q" defaultValue={sp.q ?? ""} placeholder={ranged ? "Concepto, cuenta o categoría" : "Buscar en este mes"} /></span></label>
            <label className="field">Categoría<select name="categoria" defaultValue={categoryId}><option value="">Todas las categorías</option><option value="sin-categoria">Sin categoría</option>{filterCategories.map((c) => <option key={c.id} value={c.id}>{c.parentId ? `${filterCategories.find((p) => p.id === c.parentId)?.name ?? ""} › ` : ""}{c.name}{c.archived ? " (archivada)" : ""}</option>)}</select></label><button className="btn" type="submit" aria-label="Aplicar filtros">Aplicar</button>
          </form>
        </div>
        <div className="movements-filter-options">
      <details className="more movements-date-range" open={ranged}>
        <summary>Usar otras fechas{ranged ? " · activo" : ""}</summary>
        <form className="acts" style={{ alignItems: "flex-end", paddingTop: 10 }}>
          <label className="field" style={{ flex: "1 1 150px" }}>Desde<input name="desde" type="date" defaultValue={sp.desde ?? ""} /></label>
          <label className="field" style={{ flex: "1 1 150px" }}>Hasta<input name="hasta" type="date" defaultValue={sp.hasta ?? ""} /></label>
          {tipo !== "ALL" && <input type="hidden" name="tipo" value={tipo} />}{q && <input type="hidden" name="q" value={q} />}
          {categoryId && <input type="hidden" name="categoria" value={categoryId} />}
          <button className="btn" type="submit">Ver</button>
        </form>
      </details>
          {(q || categoryId || ranged) && <Link className="lnk" href={`/app/movimientos?${new URLSearchParams({mes:p,...(tipo !== "ALL" ? {tipo} : {})})}`}>Limpiar filtros</Link>}
        </div>
      </section>
      <p className="sub">Totales de los movimientos filtrados en {cur}. Transferencias y correcciones de saldo no cuentan como ingresos ni gastos.</p>
      <div className="fc" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))" }}>
        <div className="fc-in"><small>Entró</small><b className="pos">{formatMoney(inc, cur)}</b></div>
        <div className="fc-out"><small>Salió</small><b className="neg">{formatMoney(out, cur)}</b></div>
        <div><small>Resultado</small><b className={inc.minus(out).isNegative() ? "neg" : ""}>{formatMoney(inc.minus(out), cur, { sign: true })}</b></div>
      </div>
      <div className="seg" style={{ alignSelf: "flex-start" }}>
        {[["ALL", "Todos"], ["INCOME", "Ingresos"], ["EXPENSE", "Gastos"], ["TRANSFER", "Transferencias"]].map(([k, l]) => <Link key={k} className={`segl ${tipo === k ? "on" : ""}`} href={`/app/movimientos?${new URLSearchParams({ ...rangeQ, ...(categoryId ? { categoria: categoryId } : {}), ...(k !== "ALL" ? { tipo: k } : {}), ...(q ? { q } : {}) })}`}>{l}</Link>)}
      </div>
      <div className="acts" style={{ justifyContent: "flex-end", marginBottom: -6 }}>
        {sel ? <Link className="btn sm" href={link({})}>Listo</Link> : rows.length > 0 && <Link className="btn sm" href={link({ elegir: "1" })}>Elegir varios</Link>}
      </div>
      {sel && (
        <ActionForm action={bulkMovementsAction} id="bulk" className="card bulk-bar">
          <div className="bulk-top"><b>Elegí los movimientos</b><SelectAll form="bulk" /></div>
          <div className="bulk-acts">
            <select name="categoryId" aria-label="Categoría nueva" defaultValue=""><option value="">Cambiar categoría a…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.kind === "INCOME" ? "Ingreso" : "Gasto"}: {c.label}</option>)}</select>
            <Submit className="btn" name="do" value="cat">Cambiar categoría</Submit>
            <ConfirmSubmit className="btn danger" question="¿Eliminar los movimientos elegidos? Si elegís un cheque o su impuesto, se elimina el cheque completo con ambos registros. Se borran del todo y los saldos vuelven a como estaban. No se puede deshacer." yes="Sí, eliminar">Eliminar</ConfirmSubmit>
            <input type="hidden" name="do" value="del" />
          </div>
        </ActionForm>
      )}
      <div className="card">
        {rows.length ? (
          <div className="list">
            {[...byDay.entries()].map(([day, list]) => {
              const d = new Date(day + "T00:00:00Z");
              return (
                <div key={day}>
                  <div className="crumb" style={{ padding: "14px 0 4px", borderBottom: "1px solid var(--line)" }}>{DIAS[d.getUTCDay()]} {d.getUTCDate()} de {MESES[d.getUTCMonth()]}</div>
                  {list.map((t) => {
                    const off = !!(t.reversedBy || t.reversalOfId);
                    const isIn = t.direction === "IN";
                    return sel ? (
                        <label className="li sel-row" key={t.id} style={{ opacity: off ? 0.55 : 1 }}>
                          <input type="checkbox" name="ids" value={t.id} form="bulk" aria-label={`Elegir ${t.description}`} />
                          <div className="grow"><div className="t">{t.description}</div><div className="s">{[TYPE_LABEL[t.type], t.tags.some(tag => tag.startsWith("guafra:split:")) ? "Parte de compra dividida" : null, t.category?.name, t.account.name].filter(Boolean).join(" · ")}</div></div>
                          <b className={`num ${t.type === "TRANSFER" ? "" : isIn ? "pos" : "neg"}`}>{isIn ? "+" : "−"}{formatMoney(t.amount, t.currency)}</b>
                        </label>
                      ) : (
                      <Link className="li" key={t.id} href={`/app/movimientos/${t.id}`} style={{ color: "inherit", opacity: off ? 0.55 : 1 }}>
                        {(() => { const ic = t.type === "TRANSFER" ? "swap" : categoryIcon(t.category?.name ?? (t.direction === "IN" ? "ingreso" : null)); return <span className={`cat-ic m-only t-${ICON_TONE[ic as keyof typeof ICON_TONE] ?? "s"}`}><Icon name={ic as IconName} /></span>; })()}
                        <div className="grow">
                          <div className="t" style={off ? { textDecoration: "line-through" } : undefined}>{t.description}</div>
                          <div className="s">{[TYPE_LABEL[t.type], t.tags.some(tag => tag.startsWith("guafra:split:")) ? "Parte de compra dividida" : null, t.category?.name, t.account.name, off ? (t.reversedBy ? "Anulado" : "Anulación") : null].filter(Boolean).join(" · ")}</div>
                        </div>
                        <b className={`num ${t.type === "TRANSFER" ? "" : isIn ? "pos" : "neg"}`}>{isIn ? "+" : "−"}{formatMoney(t.amount, t.currency)}</b>
                      </Link>
                    );
                  })}
                </div>
              );
            })}
            {total > visible.length && <div className="acts" style={{ justifyContent: "center", paddingTop: 14 }}><Link className="btn" href={`/app/movimientos?${new URLSearchParams({ ...rangeQ, ...(tipo !== "ALL" ? { tipo } : {}), ...(q ? { q } : {}), ...(categoryId ? { categoria: categoryId } : {}), n: String(showN + 200) })}`}>Ver más ({total - visible.length} más)</Link></div>}
          </div>
        ) : (
          <div className="empty">
            <p style={{ margin: "0 0 12px" }}>{ranged ? (q ? `No encontramos "${sp.q}" en esas fechas.` : "No hay movimientos en esas fechas.") : q ? `No encontramos "${sp.q}" en ${fmtPeriod(p).toLowerCase()}.` : `No hay movimientos en ${fmtPeriod(p).toLowerCase()}.`}</p>
            <Link className="btn" href="/app/movimientos/nuevo">+ Cargar un gasto</Link>
          </div>
        )}
      </div>
    </>
  );
}
