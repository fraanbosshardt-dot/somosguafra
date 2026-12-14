"use client";
import { useState } from "react";
import { chequeAmounts, formatChequeRate, parseChequeRate } from "@/lib/cheque";
import { formatMoney, parseAmount } from "@/lib/money";

export function ChequeBreakdown({ gross, rate, currency }: { gross: string; rate: string; currency: string }) {
  const amount = parseAmount(gross), pct = parseChequeRate(rate);
  let values: ReturnType<typeof chequeAmounts> | undefined;
  try { if (amount && pct) values = chequeAmounts(amount, pct); } catch { /* El servidor vuelve a validar. */ }
  return <div className="cheque-breakdown" aria-live="polite" role="status">{values ? <dl>
    <div><dt>Importe bruto</dt><dd>{formatMoney(values.gross, currency)}</dd></div>
    <div><dt>Impuesto al cheque · {formatChequeRate(values.rate)} %</dt><dd>{values.tax.gt(0) ? "−" : ""}{formatMoney(values.tax, currency)}</dd></div>
    <div className="cheque-net"><dt>Neto a recibir</dt><dd>{formatMoney(values.net, currency)}</dd></div>
  </dl> : <p className="sub">Ingresá un importe positivo y un porcentaje válido para ver el neto.</p>}</div>;
}

export function ChequeAmountFields({ currency, initialGross, initialRate, grossName = "amount" }: { currency: string; initialGross: string; initialRate: string; grossName?: "amount" | "chequeGrossAmount" }) {
  const [gross, setGross] = useState(initialGross), [rate, setRate] = useState(() => formatChequeRate(initialRate));
  let net = "";
  try { const g = parseAmount(gross), p = parseChequeRate(rate); if (g && p) net = chequeAmounts(g, p).net.toFixed(2); } catch { /* Impide guardar desde el servidor. */ }
  return <section className="cheque-fields">
    <div className="frow"><label className="field">Importe bruto del cheque<input name={grossName} inputMode="decimal" value={gross} onChange={e => setGross(e.target.value)} required /></label><label className="field">Impuesto al cheque (%)<input name="chequeTaxRate" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} required /><span className="hint">Editable. Usá 0 si no corresponde.</span></label></div>
    {grossName === "chequeGrossAmount" && <input type="hidden" name="amount" value={net} />}
    <ChequeBreakdown gross={gross} rate={rate} currency={currency} />
  </section>;
}
