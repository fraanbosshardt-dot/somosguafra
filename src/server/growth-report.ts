import { Prisma, type PrismaClient } from "@/generated/prisma/client";

export type GrowthRow = { code: string; visits: bigint; signups: bigint; activated: bigint; trial: bigint; paid: bigint; eligible7: bigint; returned7: bigint };
// Se agrupa una persona por campaña, sin leer importes ni conceptos personales.
// Los espacios de prueba y usuarios eliminados quedan fuera de las conversiones.
export async function growthReport(db: PrismaClient, today: string) {
  return db.$queryRaw<GrowthRow[]>(Prisma.sql`
    WITH people AS (
      SELECT DISTINCT a.entity AS code, u.id,
        (u."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS cohort_day,
        EXISTS (SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId"
          WHERE m."userId"=u.id AND m.role='OWNER' AND NOT w."excludeFromMetrics"
          AND EXISTS (SELECT 1 FROM "Transaction" t WHERE t."workspaceId"=w.id)) AS activated,
        EXISTS (SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId"
          JOIN "Subscription" s ON s."workspaceId"=w.id
          WHERE m."userId"=u.id AND m.role='OWNER' AND NOT w."excludeFromMetrics" AND s."trialEndsAt" IS NOT NULL) AS trial,
        EXISTS (SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId"
          JOIN "Invoice" i ON i."workspaceId"=w.id WHERE m."userId"=u.id AND m.role='OWNER'
          AND NOT w."excludeFromMetrics" AND i.status='approved' AND i.amount>i."refundedAmount") AS paid
      FROM "AuditLog" a JOIN "User" u ON u.id=a."userId"
      WHERE a.action='growth.signup' AND u."deletedAt" IS NULL AND EXISTS (
        SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id=m."workspaceId"
        WHERE m."userId"=u.id AND m.role='OWNER' AND NOT w."excludeFromMetrics")
    ), conversions AS (
      SELECT code, COUNT(*) AS signups, COUNT(*) FILTER (WHERE activated) AS activated,
        COUNT(*) FILTER (WHERE trial) AS trial, COUNT(*) FILTER (WHERE paid) AS paid,
        COUNT(*) FILTER (WHERE ${today}::date > cohort_day+7) AS eligible7,
        COUNT(*) FILTER (WHERE ${today}::date > cohort_day+7 AND EXISTS (
          SELECT 1 FROM "ProductActivity" p WHERE p."userId"=people.id AND p.day=cohort_day+7)) AS returned7
      FROM people GROUP BY code
    ), visits AS (SELECT entity AS code, COUNT(DISTINCT "entityId") AS visits
      FROM "AuditLog" WHERE action='growth.visit' GROUP BY entity)
    SELECT COALESCE(c.code,v.code) AS code, COALESCE(v.visits,0) AS visits,
      COALESCE(c.signups,0) AS signups, COALESCE(c.activated,0) AS activated,
      COALESCE(c.trial,0) AS trial, COALESCE(c.paid,0) AS paid,
      COALESCE(c.eligible7,0) AS eligible7, COALESCE(c.returned7,0) AS returned7
    FROM conversions c FULL OUTER JOIN visits v ON v.code=c.code
  `);
}
