"use client";
import { ruleSuggestion, type Favorite, type CategoryRule } from "@/lib/experience";
import Link from "@/components/app-link";
import { useMemo, useState } from "react";
import { ActionForm, Submit } from "@/components/forms";
import { createMovementAction } from "@/app/actions/app";
import { ZERO, formatMoney, parseAmount } from "@/lib/money";
import { DEFAULT_CHEQUE_TAX_RATE, type ReceiptMethod } from "@/lib/cheque";
import { ChequeBreakdown } from "@/components/cheque-fields";

type Account = { id: string; name: string; currency: string; type?: string };
type Category = { id: string; name: string; kind: "INCOME" | "EXPENSE"; parentId: string | null };
type Kind = "EXPENSE" | "INCOME" | "TRANSFER";
type Status = "PAID" | "PARTIAL" | "PENDING";
export type History = { d: string; c: string }[]; // concepto ya usado → categoría elegida

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
// Palabras frecuentes → nombre de categoría (se usa si nunca cargaste ese concepto).
const HINTS: [RegExp, string][] = [
  [/super|almacen|verduleria|carniceria|mercado|chino|kiosco/, "supermercado"],
  [/nafta|combustible|uber|taxi|colectivo|subte|sube|peaje|estacionamiento|cabify/, "transporte"],
  [/luz|gas|agua|internet|telefono|celular|cable|expensa|edesur|edenor|metrogas/, "servicios"],
  [/alquiler/, "alquiler"],
  [/farmacia|medico|prepaga|obra social|dentista|osde|swiss/, "salud"],
  [/colegio|escuela|universidad|curso|facultad|libro/, "educaci"],
  [/restaurant|resto|bar|cafe|delivery|pedidosya|rappi|cine|salida/, "salida"],
  [/ropa|zapatilla|indumentaria/, "ropa"],
  [/netflix|spotify|disney|hbo|youtube|amazon prime|suscrip/, "suscrip"],
  [/sueldo|salario|haberes/, "sueldo"],
  [/afip|arba|impuesto|monotributo|abl|patente/, "impuesto"],
];

export function MovementForm({ accounts, categories, today, initialKind, initialAccount, initialStatus, baseCurrency, idem, history, back, cards = [], favorites = [], rules = [], initialDescription = "", initialCategory = "" }: { favorites?: Favorite[]; rules?: CategoryRule[]; initialDescription?: string; initialCategory?: string; cards?: { id: string; name: string; issuer: string }[]; accounts: Account[]; categories: Category[]; today: string; initialKind: Kind; initialAccount?: string; initialStatus?: Status; baseCurrency: string; idem: string; history: History; back?: string }) {
  const [splitMode, setSplitMode] = useState(false);
  const [parts, setParts] = useState([{ categoryId: "", amount: "" }, { categoryId: "", amount: "" }]);
  const [kind, setKind] = useState<Kind>(initialKind);
  const [status, setStatus] = useState<Status>(initialStatus ?? "PAID");
  const [desc, setDesc] = useState(initialDescription);
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState("");
  const [receiptMethod, setReceiptMethod] = useState<ReceiptMethod>("TRANSFER");
  const [chequeTaxRate, setChequeTaxRate] = useState(DEFAULT_CHEQUE_TAX_RATE.replace(".", ","));
  const [chequeTaxEnabled, setChequeTaxEnabled] = useState(true);
  const cheque = kind === "INCOME" && receiptMethod === "CHEQUE";
  const [cat, setCat] = useState(initialCategory);
  const [catTouched, setCatTouched] = useState(false);
  const [account, setAccount] = useState(accounts.find((a) => a.id === initialAccount)?.id ?? accounts[0].id);
  const [repeat, setRepeat] = useState(false);
  const splitting = splitMode && kind === "EXPENSE" && status === "PAID" && !repeat;
  const [freq, setFreq] = useState("MONTHLY");
  const [more, setMore] = useState(initialStatus === "PENDING");
  // "Corresponde al mes": sigue a la fecha (de pago o de vencimiento) hasta que lo cambies a mano.
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [periodTouched, setPeriodTouched] = useState(false);
  const follow = (d: string) => { if (!periodTouched && /^\d{4}-\d{2}/.test(d)) setPeriod(d.slice(0, 7)); };
  const [toAccount, setToAccount] = useState(accounts.find((a) => a.id !== account)?.id ?? "");
  const g = kind === "EXPENSE";
  const cur = accounts.find((a) => a.id === account)?.currency ?? baseCurrency;
  const toCur = accounts.find((a) => a.id === toAccount)?.currency;
  const accName = accounts.find((a) => a.id === account)?.name ?? "";
  const cats = useMemo(() => {
    const k = g ? "EXPENSE" : "INCOME";
    const parents = categories.filter((c) => c.kind === k && !c.parentId);
    return parents.flatMap((p) => [{ id: p.id, label: p.name }, ...categories.filter((c) => c.parentId === p.id).map((c) => ({ id: c.id, label: `${p.name} › ${c.name}` }))]);
  }, [categories, g]);

  // Categoría sugerida: la que usaste la última vez con ese concepto; si no, por palabras clave.
  const suggest = (text: string) => {
    const t = norm(text);
    if (t.length < 3) return "";
    const ok = new Set(cats.map((c) => c.id));
    const rule = ruleSuggestion(rules, kind, text);
    if (rule && ok.has(rule)) return rule;
    const h = history.find((x) => norm(x.d) === t) ?? history.find((x) => norm(x.d).startsWith(t));
    if (h && ok.has(h.c)) return h.c;
    const hint = HINTS.find(([re]) => re.test(t))?.[1];
    const byName = cats.find((c) => (hint && norm(c.label).includes(hint)) || norm(c.label).split(" › ").some((n) => n.length > 3 && t.includes(n)));
    return byName?.id ?? "";
  };
  const onDesc = (v: string) => { setDesc(v); if (!catTouched) setCat(suggest(v)); };

  const statusLabel = status === "PAID" ? (g ? "Pagado" : "Cobrado") : status === "PENDING" ? "Pendiente" : "En parte";
  const hint = (() => {
    const tot = parseAmount(amount);
    if (kind === "TRANSFER") return "Una transferencia no cuenta como ingreso ni como gasto: el dinero solo cambia de cuenta.";
    if (!tot || cheque) return null;
    if (status === "PENDING") return `Queda ${g ? "a pagar" : "a cobrar"} ${formatMoney(tot, cur)}. Tu saldo no cambia hasta que lo registres.`;
    const p = parseAmount(status === "PAID" ? paid || amount : paid);
    if (!p) return `Escribí cuánto ${g ? "pagaste" : "cobraste"}.`;
    if (status === "PARTIAL") return p.gte(tot) ? `Eso cubre el total: elegí "${g ? "Pagado" : "Cobrado"}".` : `${g ? "Salen" : "Entran"} ${formatMoney(p, cur)} y quedan ${formatMoney(tot.minus(p), cur)} ${g ? "a pagar" : "a cobrar"}.`;
    return null;
  })();

  const seg = <T extends string>(value: T, set: (v: T) => void, opts: [T, string][]) => (
    <div className="seg" style={{ display: "flex" }}>{opts.map(([k, l]) => <button type="button" key={k} aria-pressed={value === k} className={value === k ? "on" : ""} style={{ flex: 1 }} onClick={() => set(k)}>{l}</button>)}</div>
  );

  return (
    <ActionForm action={createMovementAction} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="idem" value={idem} />
      {favorites.length > 0 && <label className="field">Usar un favorito<select value="" onChange={e => { const f = favorites.find(x => x.id === e.target.value); if (!f) return; setKind(f.kind); setDesc(f.name); setCat(f.categoryId ?? ""); setCatTouched(!!f.categoryId); setAccount(f.accountId); setAmount(""); setPaid(""); setSplitMode(false); setParts([{categoryId:"",amount:""},{categoryId:"",amount:""}]); }}><option value="">Elegí un concepto habitual…</option>{favorites.map(f => <option key={f.id} value={f.id}>{f.name} · {f.kind === "EXPENSE" ? "Gasto" : "Ingreso"}</option>)}</select><span className="hint">Completamos cuenta y categoría. Ingresá el importe y revisá antes de guardar.</span></label>}
      {seg(kind, (k) => { setKind(k); setCat(""); setCatTouched(false); }, [["EXPENSE", "Gasto"], ["INCOME", "Ingreso"], ["TRANSFER", "Transferencia"]])}

      {kind === "TRANSFER" ? (
        <>
          <label className="field">Importe ({cur})<input name="amount" className="amount-in" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></label>
          <div className="frow">
            <label className="field">Desde<select name="fromAccountId" value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></label>
            <label className="field">Hacia<select name="toAccountId" value={toAccount} onChange={(e) => setToAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></label>
          </div>
          {toCur && toCur !== cur && <label className="field">Cotización usada ({baseCurrency} por {cur === baseCurrency ? toCur : cur})<input name="fxRate" inputMode="decimal" placeholder="Ej.: 1.415" /></label>}
          <details className="more"><summary>Más opciones</summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 8 }}>
              <label className="field">Fecha<input name="date" type="date" defaultValue={today} /></label>
              <label className="field">Concepto<input name="description" placeholder="Ej.: Fondos para gastos diarios" /></label>
            </div>
          </details>
        </>
      ) : (
        <>
          <div className="frow movement-main-fields" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)" }}>
            <label className="field">{cheque ? "Importe bruto del cheque" : "Importe"}<input name="amount" className="amount-in" inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus /></label>
            <label className="field">Concepto<input name="description" placeholder={g ? "Ej.: Supermercado" : "Ej.: Sueldo"} value={desc} onChange={(e) => onDesc(e.target.value)} list="mv-history" autoComplete="off" /></label>
          </div>
          {kind === "INCOME" && <label className="field">Medio de cobro<select name="receiptMethod" value={receiptMethod} onChange={e => { const method = e.target.value as ReceiptMethod; setReceiptMethod(method); if (method === "CHEQUE") { setStatus("PENDING"); setRepeat(false); setPaid(""); setMore(false); if (accounts.find(a => a.id === account)?.type === "INVESTMENT") setAccount(accounts.find(a => a.type !== "INVESTMENT")?.id ?? account); } }}><option value="TRANSFER">Transferencia</option><option value="CASH">Efectivo</option><option value="CHEQUE">Cheque</option><option value="OTHER">Otro</option></select></label>}
          {cheque && <section className="cheque-entry product-section" aria-label="Datos del cheque">
            <label className="simtg"><input type="checkbox" checked={chequeTaxEnabled} onChange={e => setChequeTaxEnabled(e.target.checked)} /><span>Descontar impuesto al cheque</span></label>
            {chequeTaxEnabled ? <label className="field">Impuesto al cheque (%)<input name="chequeTaxRate" inputMode="decimal" value={chequeTaxRate} onChange={e => setChequeTaxRate(e.target.value)} required /><span className="hint">1,20 % inicial. Podés cambiarlo según el descuento de tu operación.</span></label> : <input type="hidden" name="chequeTaxRate" value="0" />}
            <ChequeBreakdown gross={amount} rate={chequeTaxEnabled ? chequeTaxRate : "0"} currency={cur} />
            <div className="field">Acreditación{seg(status, setStatus, [["PENDING", "Pendiente de acreditación"], ["PAID", "Ya acreditado"]])}</div>
            <div className="frow"><label className="field">Cuenta de acreditación<select name="accountId" value={account} onChange={e => setAccount(e.target.value)}>{accounts.filter(a => a.type !== "INVESTMENT").map(a => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></label><label className="field">{status === "PENDING" ? "Fecha prevista de acreditación" : "Fecha de acreditación"}<input key={status} name={status === "PENDING" ? "dueDate" : "effectiveDate"} type="date" defaultValue={today} onChange={e => follow(e.target.value)} required /></label></div>
            <p className="sub">{status === "PENDING" ? "El neto queda en Próximos cobros. El saldo no aumenta hasta que confirmes la acreditación." : "Se guardan juntos el ingreso bruto y el impuesto. A tu saldo se suma el neto."}</p>
          </section>}
          {(() => {
            // ¿Parece el resumen de una tarjeta? Se pregunta antes de guardar, para no contarlo dos veces.
            if (kind !== "EXPENSE" || desc.trim().length < 3) return null;
            const plain = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const t = plain(desc);
            const words = (x: string) => plain(x).split(/\s+/).filter((w) => w.length >= 4 && !/^(banco|tarjeta|credito)$/.test(w));
            const card = cards.find((c) => [...words(c.name), ...words(c.issuer)].some((w) => t.includes(w)));
            const looks = card || /\b(visa|master|mastercard|amex|american express|cabal|naranja|tarjeta|resumen)\b/.test(t);
            if (!looks) return null;
            return card ? (
              <div className="notice" role="status">¿Es el resumen de tu tarjeta <b style={{ fontWeight: 500 }}>{card.name}</b>? Si lo cargás acá y también en la tarjeta, se cuenta dos veces. <Link className="lk" href={`/app/tarjetas/${card.id}?ver=resumen#panel`}>Cargarlo en la tarjeta</Link>. Si es otra cosa, seguí nomás.</div>
            ) : (
              <div className="notice" role="status">¿Es el resumen de una tarjeta de crédito? Te conviene crear la tarjeta en modo “solo el resumen”: lo anotás una vez por mes, Somos Guafra te avisa el vencimiento y no se duplica. <Link className="lk" href="/app/tarjetas">Crear la tarjeta</Link>. Si es otra cosa, seguí nomás.</div>
            );
          })()}
          <datalist id="mv-history">{[...new Set(history.map((h) => h.d))].slice(0, 40).map((d) => <option key={d} value={d} />)}</datalist>
          <label className="field" hidden={splitting}>Categoría
            <select name="categoryId" disabled={splitting} value={cat} onChange={(e) => { setCat(e.target.value); setCatTouched(true); }}>
              <option value="">Sin categoría</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              <option value="__new">+ Nueva categoría…</option>
            </select>
          </label>
          {kind === "EXPENSE" && status === "PAID" && !repeat && <label className="simtg"><input type="checkbox" checked={splitMode} onChange={e => setSplitMode(e.target.checked)} /><span>Dividir esta compra entre categorías</span></label>}
          {splitting && <section className="split-purchase product-section"><input type="hidden" name="split" value="on" /><p className="sub">Ingresá el total arriba y repartilo acá. Se guardan partes vinculadas que suman una sola salida de dinero. Cada parte se puede corregir o eliminar por separado.</p>{parts.map((part, i) => <div className="product-part" key={i}><label className="field">Categoría {i + 1}<select name="splitCategory" value={part.categoryId} onChange={e => setParts(x => x.map((p,j) => j === i ? {...p,categoryId:e.target.value}:p))}><option value="">Elegí categoría</option>{cats.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label><label className="field">Importe<input name="splitAmount" inputMode="decimal" value={part.amount} onChange={e => setParts(x => x.map((p,j) => j === i ? {...p,amount:e.target.value}:p))} /></label>{parts.length > 2 && <button className="btn sm ghost" type="button" aria-label={`Quitar parte ${i+1}`} onClick={() => setParts(x => x.filter((_,j) => j !== i))}>Quitar</button>}</div>)}<div className="acts">{parts.length < 10 && <button className="btn sm" type="button" onClick={() => setParts(x => [...x,{categoryId:"",amount:""}])}>Agregar categoría</button>}<span role="status">Distribuido: {formatMoney(parts.reduce((sum,p) => sum.plus(parseAmount(p.amount) ?? ZERO), ZERO), cur)} de {formatMoney(parseAmount(amount) ?? ZERO, cur)}</span></div></section>}
          {!splitting && cat === "__new" && <label className="field">Nombre de la categoría nueva<input name="newCategory" placeholder="Ej.: Mascotas" autoFocus /></label>}
          {!more && !cheque && <p className="sub" style={{ margin: 0 }}>{statusLabel} hoy · {g ? "desde" : "en"} {accName} · una sola vez</p>}
          <details className="more" open={more} onToggle={(e) => setMore((e.target as HTMLDetailsElement).open)}>
            <summary>{more ? "Menos opciones" : cheque ? "Más opciones: mes y notas" : "Más opciones: otra fecha, cuenta, pendiente o que se repita"}</summary>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 10 }}>
              {!cheque && <><label className="field">{g ? "Cuenta" : "Cuenta donde entra"}<select name="accountId" value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}</select></label>
              <div className="field">Estado{seg(status, setStatus, [["PAID", g ? "Pagado" : "Cobrado"], ["PARTIAL", "En parte"], ["PENDING", "Pendiente"]])}</div></>}
              {!cheque && status !== "PENDING" && (
                <div className="frow">
                  <label className="field">{g ? "Fecha de pago" : "Fecha de cobro"}<input name="effectiveDate" type="date" defaultValue={today} onChange={(e) => status === "PAID" && follow(e.target.value)} /></label>
                  <label className="field">{status === "PARTIAL" ? (g ? "¿Cuánto pagaste?" : "¿Cuánto cobraste?") : g ? "Pagaste (si fue distinto)" : "Cobraste (si fue distinto)"}<input name="paidAmount" inputMode="decimal" placeholder={amount || "0,00"} value={paid} onChange={(e) => setPaid(e.target.value)} /></label>
                </div>
              )}
              {!cheque && status !== "PAID" && <label className="field">{status === "PARTIAL" ? "El resto vence el" : "Vence el"}<input name="dueDate" type="date" defaultValue={today} onChange={(e) => follow(e.target.value)} /></label>}
              {kind === "INCOME" && !cheque && !repeat && <p className="hint" style={{ margin: 0 }}>¿Lo cobrás seguido (sueldo, alquiler, cosecha)? Marcá que se repite: así el flujo de caja lo cuenta en los meses y años que vienen.</p>}
              {!cheque && <div className="field">¿Se repite?
                <div className="seg" style={{ display: "flex" }}>
                  {[["no", "Una sola vez"], ["MONTHLY", "Todos los meses"], ["other", "Otra frecuencia"]].map(([k, l]) => (
                    <button type="button" key={k} className={(k === "no" ? !repeat : k === "MONTHLY" ? repeat && freq === "MONTHLY" : repeat && freq !== "MONTHLY") ? "on" : ""} style={{ flex: 1 }}
                      onClick={() => { setRepeat(k !== "no"); setFreq(k === "other" ? (freq === "MONTHLY" ? "WEEKLY" : freq) : "MONTHLY"); }}>{l}</button>
                  ))}
                </div>
              </div>}
              {!cheque && repeat && (
                <>
                  <input type="hidden" name="repeat" value="on" />
                  <input type="hidden" name="frequency" value={freq} />
                  <div className="frow">
                    {freq !== "MONTHLY" && (
                      <label className="field">Frecuencia<select value={freq} onChange={(e) => setFreq(e.target.value)}>
                        {[["WEEKLY", "Cada semana"], ["BIWEEKLY", "Cada 2 semanas"], ["BIMONTHLY", "Cada 2 meses"], ["QUARTERLY", "Cada 3 meses"], ["SEMIANNUAL", "Cada 6 meses"], ["ANNUAL", "Una vez por año"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select></label>
                    )}
                    <label className="field">Hasta (opcional)<input name="until" type="date" /></label>
                  </div>
                  <label className="simtg"><input type="checkbox" name="variable" /><span>El importe cambia cada vez (por ejemplo, luz o gas)</span></label>
                </>
              )}
              <label className="field">Corresponde al mes<input name="economicPeriod" type="month" value={period} onChange={(e) => { setPeriodTouched(true); setPeriod(e.target.value); }} /><span className="hint" style={{ fontWeight: 400 }}>Cualquier mes, también de años que vienen. Se ajusta solo a la fecha.</span></label>
              {kind === "INCOME" && status !== "PAID" && <label className="simtg"><input type="checkbox" name="probable" /><span>Todavía no es seguro (por ejemplo, un cobro que puede no llegar)</span></label>}
              <label className="field">Notas<input name="notes" /></label>
            </div>
          </details>
        </>
      )}
      {hint && <div className="calc" aria-live="polite">{hint}</div>}
      {back && <input type="hidden" name="back" value={back} />}
      {kind !== "TRANSFER" && <div className="calc" aria-live="polite"><b>Antes de guardar</b><p className="sub" style={{margin:"6px 0 0"}}>{status === "PENDING" ? "No cambia el saldo todavía" : `${g ? "Sale de" : "Entra en"} ${accName}`} · {splitting ? "Compra distribuida entre categorías" : cats.find(c => c.id === cat)?.label ?? "Sin categoría"}. {status === "PAID" ? "Se registra una sola vez; no realiza una operación bancaria." : "Revisá la fecha y lo que queda pendiente."}</p></div>}
      <div className="acts" style={{ justifyContent: "flex-end" }}><Submit>Guardar</Submit></div>
    </ActionForm>
  );
}
