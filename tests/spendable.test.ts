import { expect, it } from "vitest";
import { currentSpendable, spendableUntil } from "@/server/spendable";
import type { OpenItem } from "@/server/ledger";
import { dec } from "@/lib/money";
const day = (s: string) => new Date(`${s}T00:00:00Z`);
const pay = (date: string, currency = "ARS") => ({ direction: "PAYABLE" as const, currency, dueDate: day(date), remaining: dec(100) });
it("reserva los pagos del último día y cuenta ese día en el presupuesto mensual", () => {
  const result = spendableUntil(1000, [pay("2026-11-30"), pay("2026-12-01"), pay("2026-11-30", "USD")], "ARS", day("2026-11-15"), day("2026-11-30"), true);
  expect(result.owed.toFixed()).toBe("100"); expect(result.left.toFixed()).toBe("900"); expect(result.days).toBe(16);
});
it("reserva vencimientos del mismo día del cobro sin dar por cobrado ese ingreso", () => {
  const result = spendableUntil(1000, [pay("2026-12-01")], "ARS", day("2026-11-30"), day("2026-12-01"), false);
  expect(result.days).toBe(1); expect(result.left.toFixed()).toBe("900");
});
it("el último día y el déficit no provocan división por cero ni gasto diario positivo", () => {
  const result = spendableUntil(50, [pay("2026-11-30")], "ARS", day("2026-11-30"), day("2026-11-30"), true);
  expect(result.days).toBe(1); expect(result.left.toFixed()).toBe("-50"); expect(result.perDay.isZero()).toBe(true);
});

const item = (date: string, patch: Partial<OpenItem> = {}): OpenItem => ({
  ...pay(date), id: date, description: "Prueba", economicPeriod: date.slice(0, 7), amount: dec(100),
  certainty: "CONFIRMED", overdue: false, status: "PENDING", category: null, ...patch,
});

it("elige el cobro más cercano sin depender del orden e ignora cobros de hoy, otras monedas y cereal estimado", () => {
  const result = currentSpendable(1000, [
    item("2027-04-18", { direction: "RECEIVABLE" }),
    item("2027-04-15", { direction: "RECEIVABLE" }),
    item("2026-12-11", { direction: "RECEIVABLE" }),
    item("2026-12-12", { direction: "RECEIVABLE", currency: "USD" }),
    item("2026-12-13", { direction: "RECEIVABLE", recurringRuleId: "grain", category: "Venta de cereal" }),
    item("2026-12-10", { remaining: dec(40), status: "PARTIAL" }),
    item("2027-04-15"), item("2027-04-16"), item("2026-12-15", { currency: "USD" }),
  ], "ARS", day("2026-12-11"));
  expect(result.until).toEqual(day("2027-04-15"));
  expect(result.cash.toString()).toBe("1000");
  expect(result.owed.toString()).toBe("140");
  expect(result.left.toString()).toBe("860");
});

it("sin cobro futuro usa el último día del mes y conserva el cálculo anterior de Inicio", () => {
  const today = day("2026-12-11");
  const rows = [item("2026-11-30"), item("2026-12-31"), item("2027-01-01"), item("2026-12-11", { direction: "RECEIVABLE" })];
  const result = currentSpendable(1000, rows, "ARS", today);
  expect(result.nextIn).toBeUndefined();
  expect(result.until).toEqual(day("2026-12-31"));
  expect(result).toMatchObject(spendableUntil(1000, rows, "ARS", today, day("2026-12-31"), true));
  expect(result.left.toString()).toBe("800");
});
