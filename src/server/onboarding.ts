// Alta del espacio con lo mínimo para mostrar "te queda", y los gastos fijos que se suman después desde Inicio.
// Primero se valida todo y después se guarda: un dato mal escrito nunca deja una carga a medias.
import type { Db } from "./ledger";
import { createAccount, UserError } from "./ledger";
import { createRule, materialize } from "./recurring";
import { MATERIALIZE_DAYS } from "./forecast";
import { lockWorkspace } from "./workspace-lock";
import { todayIn } from "@/lib/dates";
import { parseAmount } from "@/lib/money";
import { starterModules, type ModuleKey } from "@/lib/modules";

const text = (v: unknown) => String(v ?? "").trim();
// El próximo día "day" del mes desde hoy (el 31 en un mes de 30 es el último día).
export function nextMonthDay(day: number, today: Date): Date {
  const y = today.getUTCFullYear(), m = today.getUTCMonth();
  const at = (mm: number) => new Date(Date.UTC(y, mm, Math.min(day, new Date(Date.UTC(y, mm + 1, 0)).getUTCDate())));
  return at(m) >= today ? at(m) : at(m + 1);
}
const dayOf = (v: unknown, message: string) => {
  const t = text(v), n = Number(t);
  if (!/^\d{1,2}$/.test(t) || n < 1 || n > 31) throw new UserError(message);
  return n;
};
const positive = (v: unknown, empty: string) => {
  if (!text(v)) throw new UserError(empty);
  const a = parseAmount(text(v));
  if (!a || !a.gt(0) || a.gte("10000000000000000")) throw new UserError("Revisá los montos: escribilos como 150000 o 150.000,50.");
  return a;
};
const refresh = (db: Db, ws: string, today: Date) => materialize(db, ws, new Date(today.getTime() + MATERIALIZE_DAYS * 864e5));

export type OnboardingInput = { skip: boolean; varies: boolean; balance: unknown; income: unknown; payday: unknown; country: string; currency: string; timezone: string; alsoEnable?: ModuleKey };

export async function completeOnboarding(db: Db, ws: string, input: OnboardingInput, now = new Date()) {
  let balance = null, income = null, payday = 0;
  if (!input.skip) {
    if (!text(input.balance)) throw new UserError("Escribí cuánta plata tenés hoy. Si no tenés, poné 0.");
    balance = parseAmount(text(input.balance));
    if (!balance || balance.abs().gte("10000000000000000")) throw new UserError("No entendemos cuánta plata tenés. Escribilo como 150000 o 150.000,50.");
    if (!input.varies) {
      income = positive(input.income, "Escribí cuánto cobrás por mes, o marcá que tus ingresos cambian.");
      payday = dayOf(input.payday, "Escribí qué día cobrás, del 1 al 31.");
    }
  }
  // Solo la primera vez: dos toques seguidos no crean dos cuentas.
  const modules = { ...starterModules(), ...(input.alsoEnable ? { [input.alsoEnable]: true } : {}) };
  const claimed = await db.workspace.updateMany({ where: { id: ws, onboardedAt: null }, data: { modules, country: input.country, baseCurrency: input.currency, timezone: input.timezone, onboardedAt: now } });
  if (!claimed.count || !balance) return claimed.count === 1;
  const today = todayIn(input.timezone, now);
  const account = await createAccount(db, ws, { name: "Mi cuenta", type: "SAVINGS", currency: input.currency, initialBalance: balance, initialDate: today });
  if (income) {
    const category = await db.category.findFirst({ where: { workspaceId: ws, kind: "INCOME", name: "Sueldo" }, select: { id: true } });
    await createRule(db, ws, { direction: "RECEIVABLE", description: "Sueldo", amount: income, currency: input.currency, categoryId: category?.id ?? null, accountId: account.id, frequency: "MONTHLY", dayOfMonth: payday, startDate: nextMonthDay(payday, today) });
    await refresh(db, ws, today);
  }
  return true;
}

export async function addFixedBills(db: Db, ws: string, rows: { name: unknown; amount: unknown; day: unknown }[], today: Date) {
  if (!rows.length) throw new UserError("Elegí al menos un gasto.");
  if (rows.length > 30) throw new UserError("Cargá hasta 30 gastos por vez.");
  const bills = rows.map((r) => {
    const name = text(r.name).slice(0, 40);
    if (!name) throw new UserError("Poné qué es cada gasto.");
    return { name, amount: positive(r.amount, `Escribí cuánto pagás de ${name}. Si no lo sabés justo, poné un aproximado.`), day: dayOf(r.day, `Escribí qué día vence ${name}, del 1 al 31.`) };
  });
  if (new Set(bills.map((b) => b.name.toLowerCase())).size !== bills.length) throw new UserError("Hay dos gastos con el mismo nombre. Cambiá uno.");
  const [space, taken, accounts, cats] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: ws }, select: { baseCurrency: true } }),
    db.recurringRule.findMany({ where: { workspaceId: ws, direction: "PAYABLE" }, select: { description: true } }),
    db.account.findMany({ where: { workspaceId: ws, active: true, type: { notIn: ["CREDIT_CARD", "INVESTMENT"] } }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true, currency: true } }),
    db.category.findMany({ where: { workspaceId: ws, kind: "EXPENSE", archived: false }, select: { id: true, name: true } }),
  ]);
  const known = new Set(taken.map((r) => r.description.trim().toLowerCase()));
  const account = accounts.find((a) => a.currency === space.baseCurrency);
  // Lo que ya estaba programado no se repite (doble toque o dos pestañas).
  for (const b of bills.filter((x) => !known.has(x.name.toLowerCase()))) {
    await createRule(db, ws, { direction: "PAYABLE", description: b.name, amount: b.amount, currency: space.baseCurrency, categoryId: cats.find((c) => c.name.toLowerCase() === b.name.toLowerCase())?.id ?? null, accountId: account?.id ?? null, frequency: "MONTHLY", dayOfMonth: b.day, startDate: nextMonthDay(b.day, today) });
  }
  await refresh(db, ws, today);
}

// "No tengo gastos fijos": se guarda junto a las preferencias del espacio.
export const saidNoBills = (modules: unknown) => !!modules && typeof modules === "object" && (modules as Record<string, unknown>)._noBills === true;
export async function setNoBills(db: Db, ws: string) {
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, ws);
    const { modules } = await tx.workspace.findUniqueOrThrow({ where: { id: ws }, select: { modules: true } });
    const current = modules && typeof modules === "object" && !Array.isArray(modules) ? modules : {};
    await tx.workspace.update({ where: { id: ws }, data: { modules: { ...current, _noBills: true } } });
  });
}
