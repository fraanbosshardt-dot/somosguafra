// "Parece que se repite": gastos e ingresos cargados a mano una vez por mes, tres meses seguidos, con importes parecidos.
// Solo sugiere: no crea nada hasta que la persona lo confirma.
import type { ObligationDirection } from "@/generated/prisma/enums";
import type { Db } from "./ledger";
import { dec } from "@/lib/money";
import { addMonths, period, periodStart } from "@/lib/dates";
import type Decimal from "decimal.js";

export type RecurringSuggestion = { id: string; direction: ObligationDirection; description: string; amount: Decimal; currency: string; categoryId: string | null; accountId: string; day: number; next: Date; varies: boolean; months: number };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

export async function recurringSuggestions(db: Db, ws: string, today: Date, limit = 5): Promise<RecurringSuggestion[]> {
  const p0 = period(today);
  const [rows, rules, pending] = await Promise.all([
    db.transaction.findMany({
      where: { workspaceId: ws, type: { in: ["INCOME", "EXPENSE"] }, obligationId: null, reversalOfId: null, reversedBy: null, transferGroupId: null, effectiveDate: { gte: periodStart(addMonths(p0, -3)), lte: today }, account: { active: true, type: { notIn: ["CREDIT_CARD", "INVESTMENT"] } } },
      select: { id: true, type: true, direction: true, description: true, amount: true, currency: true, categoryId: true, accountId: true, effectiveDate: true, tags: true },
      orderBy: { effectiveDate: "asc" },
    }),
    db.recurringRule.findMany({ where: { workspaceId: ws }, select: { description: true, direction: true } }),
    db.obligation.findMany({ where: { workspaceId: ws, status: { in: ["PENDING", "PARTIAL"] } }, select: { description: true, direction: true } }),
  ]);
  const known = new Set([...rules, ...pending].map((r) => `${r.direction}/${norm(r.description)}`));
  const groups = new Map<string, typeof rows>();
  for (const t of rows) {
    const direction = t.type === "INCOME" ? "RECEIVABLE" : "PAYABLE";
    if (t.direction !== (t.type === "INCOME" ? "IN" : "OUT") || known.has(`${direction}/${norm(t.description)}`) || t.tags.some((x) => x.startsWith("guafra:split:"))) continue;
    const k = `${direction}/${t.currency}/${norm(t.description)}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const out: RecurringSuggestion[] = [];
  for (const g of groups.values()) {
    const months = g.map((t) => period(t.effectiveDate)), last = g[g.length - 1];
    // Una sola vez por mes y sin saltear: el súper, que pasa varias veces, no entra.
    if (new Set(months).size !== g.length || g.length < 3 || months.some((p, i) => i > 0 && p !== addMonths(months[i - 1], 1)) || months[months.length - 1] < addMonths(p0, -1)) continue;
    const values = g.map((t) => dec(t.amount)), low = values.reduce((a, b) => (b.lt(a) ? b : a)), high = values.reduce((a, b) => (b.gt(a) ? b : a));
    if (high.gt(low.times(1.5))) continue;
    const day = last.effectiveDate.getUTCDate();
    const on = (p: string) => { const s = periodStart(p); return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), Math.min(day, new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 1, 0)).getUTCDate()))); };
    let p = addMonths(period(last.effectiveDate), 1);
    if (on(p) < today) p = addMonths(p, 1);
    out.push({ id: last.id, direction: last.type === "INCOME" ? "RECEIVABLE" : "PAYABLE", description: last.description, amount: dec(last.amount), currency: last.currency, categoryId: last.categoryId, accountId: last.accountId, day, next: on(p), varies: !high.eq(low), months: g.length });
  }
  return out.sort((a, b) => b.amount.comparedTo(a.amount)).slice(0, limit);
}
