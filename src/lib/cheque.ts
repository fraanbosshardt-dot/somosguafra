import { dec, round2, type MoneyValue } from "./money";

export const DEFAULT_CHEQUE_TAX_RATE = "1.20";
export const RECEIPT_METHODS = ["TRANSFER", "CASH", "CHEQUE", "OTHER"] as const;
export type ReceiptMethod = typeof RECEIPT_METHODS[number];

// Un porcentaje no usa separadores de miles: 1.234 y 1,234 significan 1,234 %.
export function parseChequeRate(text: string) {
  const value = text.trim();
  return /^-?\d+(?:[.,]\d{1,3})?$/.test(value) ? dec(value.replace(",", ".")) : null;
}

export function formatChequeRate(value: MoneyValue) {
  const rate = dec(value);
  return rate.toFixed(Math.max(2, rate.decimalPlaces())).replace(".", ",");
}

export function chequeAmounts(gross: MoneyValue, taxRate: MoneyValue = DEFAULT_CHEQUE_TAX_RATE) {
  const amount = dec(gross), rate = dec(taxRate);
  if (!amount.isFinite() || !amount.gt(0) || !round2(amount).eq(amount)) throw new Error("El importe del cheque debe ser positivo y tener hasta dos decimales.");
  if (!rate.isFinite() || rate.lt(0) || rate.gte(100) || rate.decimalPlaces() > 3) throw new Error("El porcentaje debe estar entre 0 y menos de 100, con hasta tres decimales.");
  const tax = round2(amount.times(rate).dividedBy(100));
  const net = amount.minus(tax);
  if (!net.gt(0)) throw new Error("El descuento debe dejar un neto mayor a cero.");
  return { gross: amount, rate, tax, net };
}
