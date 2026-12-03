import type { Prisma, PrismaClient } from "@/generated/prisma/client";

type PaymentMonth = {
  month: string;
  kind: string;
  currency: string;
  estimatedDate: boolean;
  amount: Prisma.Decimal;
  count: bigint;
};

// Los informes consumen totales, no necesitan descargar cada evento del ledger.
// Conserva la exclusión comercial y la historia de espacios archivados.
export async function paymentMonths(db: PrismaClient, from: Date): Promise<PaymentMonth[]> {
  return db.$queryRaw<PaymentMonth[]>`
    SELECT to_char(date_trunc('month', e."occurredAt"), 'YYYY-MM') AS month,
           e.kind, e.currency, e."estimatedDate", SUM(e.amount) AS amount, COUNT(*) AS count
    FROM "PaymentEvent" e
    JOIN "Invoice" i ON i.id = e."invoiceId"
    JOIN "Workspace" w ON w.id = i."workspaceId"
    WHERE e."occurredAt" >= ${from} AND w."excludeFromMetrics" = false
    GROUP BY 1, 2, 3, 4
    ORDER BY 1, 2, 3, 4
  `;
}
