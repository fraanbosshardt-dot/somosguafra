import Link from "@/components/app-link";
import { notFound, redirect } from "next/navigation";
import { ChequeAmountFields, ChequeBreakdown } from "@/components/cheque-fields";
import type { Metadata } from "next";
import { requireAppContext } from "@/lib/auth/app-context";
import { getDb } from "@/lib/db";
import { ZERO, formatMoney } from "@/lib/money";
import { fmtDate, isoDate } from "@/lib/dates";
import { PageHead } from "@/components/page";
import { ActionForm, Submit } from "@/components/forms";
import { deleteMovementAction, updateMovementAction } from "@/app/actions/app";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { debtForPayment, structuredDebtPayment } from "@/server/debt-payment-state";

export const metadata: Metadata = { title: "Movimiento" };

export default async function MovementDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { workspace } = await requireAppContext();
  const { id } = await params;
  const { error } = await searchParams;
  const db = getDb();
  const t = await db.transaction.findFirst({ where: { id, workspaceId: workspace.id }, include: { account: true, category: true, reversedBy: true, reversalOf: true, obligation: true } });
  if (!t) notFound();
  const cheque = t.obligation?.sourceType === "cheque";
  if (cheque && t.type === "EXPENSE" && !t.reversalOfId) {
    const income = await db.transaction.findFirst({ where: { workspaceId: workspace.id, obligationId: t.obligationId, type: "INCOME", reversalOfId: null, ...(t.reversedBy ? {} : { reversedBy: null }) }, orderBy: { createdAt: "desc" } });
    if (income) redirect(`/app/movimientos/${income.id}`);
  }
  const paymentDebt = await debtForPayment(db, workspace.id, t);
  const structuredPayment = structuredDebtPayment(paymentDebt, t);
  const internalDebtNote = t.type === "DEBT_PAYMENT" && !!t.notes?.startsWith("debt:");
  const splitTag = t.tags.find(tag => tag.startsWith("guafra:split:"));
  const splitParts = splitTag ? await db.transaction.findMany({where:{workspaceId:workspace.id,tags:{has:splitTag},reversalOfId:null},include:{category:{select:{name:true}},reversedBy:{select:{id:true}}},orderBy:[{createdAt:"asc"},{id:"asc"}]}) : [];
  const kind = t.type === "INCOME" ? "INCOME" : "EXPENSE";
  const [cats, plan, legs, accounts] = await Promise.all([
    db.category.findMany({ where: { workspaceId: workspace.id, archived: false, kind }, orderBy: [{ parentId: "asc" }, { name: "asc" }] }),
    db.installmentPlan.findFirst({ where: { transactionId: t.id } }),
    t.transferGroupId ? db.transaction.findMany({ where: { workspaceId: workspace.id, transferGroupId: t.transferGroupId, id: { not: t.id } }, include: { account: { select: { name: true } } } }) : Promise.resolve([]),
    db.account.findMany({ where: { workspaceId: workspace.id, active: true, currency: t.currency, type: cheque ? { notIn: ["CREDIT_CARD", "INVESTMENT"] } : { not: "CREDIT_CARD" } }, select: { id: true, name: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
  ]);
  const parents = cats.filter((c) => !c.parentId);
  const options = parents.flatMap((p) => [{ id: p.id, label: p.name }, ...cats.filter((c) => c.parentId === p.id).map((c) => ({ id: c.id, label: `${p.name} › ${c.name}` }))]);
  const reversed = !!(t.reversedBy || t.reversalOfId);
  const grain = t.obligation?.sourceType === "grain";
  // El importe se corrige salvo en cuotas, ventas de cereal, préstamos e inversiones (esas tienen su propia pantalla).
  const fixedAmount = !!plan || grain || t.type === "DEBT_DISBURSEMENT" || t.type === "INVESTMENT";
  // La cuenta se cambia en gastos e ingresos comunes (no en pagos de un pendiente, transferencias ni tarjetas).
  const canMove = (t.type === "INCOME" || t.type === "EXPENSE") && (!t.obligationId || cheque) && !t.transferGroupId && !plan && t.account.type !== "CREDIT_CARD";
  const isIn = t.direction === "IN";
  const transfer = t.type === "TRANSFER";
  const amountText = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(t.amount));
  const goneWith = [
    cheque ? "el ingreso del cheque y su impuesto vinculado" : null,
    transfer ? "las dos partes de la transferencia" : null,
    plan ? "las cuotas que faltan de esta compra" : null,
    // Mismo criterio que el servidor: un pendiente cargado junto con este movimiento se va con él; si no, vuelve a quedar pendiente.
    t.obligation ? (!t.obligation.recurringRuleId && !t.obligation.sourceType && Math.abs(t.obligation.createdAt.getTime() - t.createdAt.getTime()) < 10_000 ? "lo que quedaba pendiente de él" : `el pago de “${t.obligation.description}”, que vuelve a quedar pendiente`) : null,
  ].filter(Boolean);
  const question = `¿Eliminar “${t.description}”? Se borra del todo${goneWith.length ? `, junto con ${goneWith.join(" y ")}` : ""}, y el saldo de la cuenta vuelve a como estaba. No se puede deshacer.`;
  return (
    <div className="narrow">
      <Link className="lk" href="/app/movimientos">← Movimientos</Link>
      <PageHead crumb="Mi dinero" title={t.description} actions={(t.type === "INCOME" || t.type === "EXPENSE") && !reversed ? <Link className="btn" href={`/app/movimientos/nuevo?similar=${t.id}`}>Cargar uno parecido</Link> : undefined} desc={`${fmtDate(t.effectiveDate)} · ${t.account.name}${transfer && legs[0] ? ` → ${legs[0].account.name}` : ""}`} />
      {t.tags.some(tag => tag.startsWith("guafra:split:")) && <p className="notice">Esta es una parte de una compra dividida. El importe corresponde solo a esta categoría. Corregir o eliminar esta parte cambia únicamente su importe, no las otras partes.</p>}
      {splitParts.length > 0 && <details className="card more"><summary>Ver las partes de esta compra</summary><div className="list">{splitParts.map(part => <Link className="li" href={`/app/movimientos/${part.id}`} key={part.id}><span className="grow">{part.category?.name ?? "Sin categoría"}{part.reversedBy ? " · anulada" : ""}</span><b className="num">{formatMoney(part.amount,part.currency)}</b></Link>)}</div><p className="sub">Total de las partes vigentes: {formatMoney(splitParts.filter(p=>!p.reversedBy).reduce((s,p)=>s.plus(p.amount.toString()),ZERO),t.currency)}. Cada fila es una parte, no una compra adicional.</p></details>}
      {error && <p className="notice a" role="alert">{error}</p>}
      <div className="card">
        <div className="big" style={{ fontSize: 32 }}><span className={transfer ? "" : isIn ? "pos" : "neg"}>{transfer ? "" : isIn ? "+" : "−"}{formatMoney(t.amount, t.currency)}</span></div>
        {cheque && t.type === "INCOME" && <><p className="sub">Cheque: el bruto y el impuesto están vinculados. Corregir o eliminar esta operación incluye ambos registros.</p><ChequeBreakdown gross={t.amount.toString()} rate={(t.chequeTaxRate ?? t.obligation!.chequeTaxRate!).toString()} currency={t.currency} /></>}
        {t.obligation && !cheque && <p className="sub">Es un pago de “{t.obligation.description}”.</p>}
        {plan && <p className="sub">Compra en {plan.installments} cuotas con tarjeta.</p>}
        {paymentDebt && <p className="sub"><Link className="lk" href={`/app/deudas/${paymentDebt.id}`}>Ver deuda vinculada</Link></p>}
        {reversed && <div className="notice" style={{ marginTop: 10 }}>{t.reversedBy ? "Este movimiento estaba anulado." : `Anulaba a “${t.reversalOf?.description}”.`} Si ya no lo necesitás, eliminalo: se borran los dos.</div>}
      </div>
      {structuredPayment && <div className="card"><h3>Este pago cambió las condiciones de la deuda</h3><p>Un anticipo o una cancelación también cambia las cuotas. Modificar sólo el movimiento dejaría el saldo y el cronograma sin coincidir.</p><p className="sub">No se puede corregir o eliminar aisladamente desde esta pantalla. Revisá la deuda completa antes de hacer cambios.</p><Link className="btn" href={`/app/deudas/${paymentDebt!.id}`}>Revisar deuda</Link></div>}
      {!reversed && !structuredPayment && (
        <div className="card">
          <div className="chead"><h3>Corregir</h3></div>
          <ActionForm action={updateMovementAction} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <input type="hidden" name="id" value={t.id} />
            <div className="frow">
              <label className="field">Concepto<input name="description" defaultValue={t.description} maxLength={140} /></label>
              {!cheque && <label className="field">Importe{fixedAmount ? <input disabled value={formatMoney(t.amount, t.currency)} /> : <input name="amount" inputMode="decimal" defaultValue={amountText} />}</label>}
            </div>
            {cheque && <ChequeAmountFields currency={t.currency} initialGross={t.amount.toString()} initialRate={t.obligation!.chequeTaxRate!.toString()} />}
            {!transfer && (
              <div className="frow">
                <label className="field">Categoría<select name="categoryId" defaultValue={t.categoryId ?? ""}><option value="">Sin categoría</option>{options.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
                {canMove && accounts.length > 1 && <label className="field">{isIn ? "Entró en" : "Salió de"}<select name="accountId" defaultValue={t.accountId}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
              </div>
            )}
            <div className="frow">
              <label className="field">Fecha<input name="effectiveDate" type="date" defaultValue={isoDate(t.effectiveDate)} /></label>
              <label className="field">Corresponde al mes<input name="economicPeriod" type="month" defaultValue={t.economicPeriod} /></label>
            </div>
            {!internalDebtNote && <label className="field">Notas<input name="notes" defaultValue={t.notes ?? ""} /></label>}
            {internalDebtNote && <p className="sub" style={{ margin: 0 }}>El pago conserva automáticamente su vínculo con la deuda. Al corregir el importe, también se actualiza el capital pendiente.</p>}
            {fixedAmount && <p className="sub" style={{ margin: 0 }}>{grain ? "El importe de una venta de cereal se corrige desde Ventas de cereal." : plan ? "El importe de una compra en cuotas no se cambia acá: si está mal, eliminala y cargala de nuevo." : "Este importe se corrige desde su propia pantalla."}</p>}
            <div className="acts" style={{ justifyContent: "flex-end" }}><Submit>Guardar cambios</Submit></div>
          </ActionForm>
        </div>
      )}
      {!structuredPayment && <form action={deleteMovementAction} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <input type="hidden" name="id" value={t.id} />
        <p className="sub" style={{ margin: 0, maxWidth: "52ch" }}>¿Lo cargaste por error? Eliminalo: se borra del todo y el saldo vuelve a como estaba.</p>
        <ConfirmSubmit className="btn danger" question={question} yes="Sí, eliminar">Eliminar movimiento</ConfirmSubmit>
      </form>}
    </div>
  );
}
