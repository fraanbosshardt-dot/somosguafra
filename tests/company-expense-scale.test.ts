import { expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";
import { financeReport, EXPENSE_PAGE_SIZE } from "@/server/company-finance";
it("paginates all expenses without truncating monthly totals or unknown-currency counts", async () => {
  const t = await startTestDb();
  try {
    await t.db.companyExpense.createMany({ data: Array.from({ length: 51 }, (_, i) => ({ id: `expense-${String(i).padStart(3, "0")}`, name: `Gasto ${i}`, currency: "ARS", amount: "10", paidAt: new Date("2026-11-20") })) });
    await t.db.companyExpense.createMany({ data: [0, 1].map(i => ({ name: `Sin cotización ${i}`, currency: "ZZZ", amount: "100", paidAt: new Date("2026-11-19") })) });
    const reports = await Promise.all([1, 2, 3].map(page => financeReport(t.db, new Date("2026-11-30"), 1, page)));
    expect(reports.map(r => r.expenses.length)).toEqual([EXPENSE_PAGE_SIZE, EXPENSE_PAGE_SIZE, 13]);
    expect(new Set(reports.flatMap(r => r.expenses.map(e => e.id))).size).toBe(53);
    for (const report of reports) {
      expect(report.expenseTotal).toBe(53);
      expect(report.months.at(-1)).toMatchObject({ expenses: 510, unknown: 2 });
    }
    expect((await financeReport(t.db, new Date("2026-11-30"), 1, 4)).expenses).toHaveLength(0);
  } finally { await t.stop(); }
});
