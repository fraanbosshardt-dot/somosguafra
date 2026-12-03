import { Prisma, type PrismaClient } from "@/generated/prisma/client";

// Mismo criterio de businessUser: titular de al menos un espacio no excluido,
// sin usuario eliminado. EXISTS evita duplicar personas con varios espacios.
const includedOwner = Prisma.sql`m."userId" = u.id AND m.role = 'OWNER' AND w."excludeFromMetrics" = false`;
const businessUser = Prisma.sql`u."deletedAt" IS NULL AND EXISTS (
  SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id = m."workspaceId"
  WHERE ${includedOwner}
)`;

export async function signupDayCounts(db: PrismaClient, from: Date) {
  return db.$queryRaw<{ day: string; count: bigint }[]>(Prisma.sql`
    SELECT to_char(u."createdAt", 'YYYY-MM-DD') AS day, COUNT(*) AS count
    FROM "User" u WHERE ${businessUser} AND u."createdAt" >= ${from}
    GROUP BY 1 ORDER BY 1
  `);
}

export async function funnelCounts(db: PrismaClient) {
  return db.$queryRaw<{ total: bigint; verified: bigint; onboarded: bigint; activated: bigint }[]>(Prisma.sql`
    SELECT COUNT(*) AS total,
      COUNT(*) FILTER (WHERE u."emailVerified" IS NOT NULL) AS verified,
      COUNT(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id = m."workspaceId"
        WHERE ${includedOwner} AND w."onboardedAt" IS NOT NULL
      )) AS onboarded,
      COUNT(*) FILTER (WHERE EXISTS (
        SELECT 1 FROM "Membership" m JOIN "Workspace" w ON w.id = m."workspaceId"
        WHERE ${includedOwner} AND EXISTS (SELECT 1 FROM "Transaction" t WHERE t."workspaceId" = w.id)
      )) AS activated
    FROM "User" u WHERE ${businessUser}
  `);
}

export async function retentionCounts(db: PrismaClient, since: Date, today: string) {
  return db.$queryRaw<{ days: number; eligible: bigint; returned: bigint }[]>(Prisma.sql`
    WITH people AS (
      SELECT u.id, (u."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS cohort_day
      FROM "User" u WHERE ${businessUser} AND u."createdAt" >= ${since}
    )
    SELECT d.days, COUNT(p.id) AS eligible,
      COUNT(p.id) FILTER (WHERE EXISTS (
        SELECT 1 FROM "ProductActivity" a
        WHERE a."userId" = p.id AND a.day = p.cohort_day + d.days
      )) AS returned
    FROM (VALUES (7), (30)) AS d(days)
    LEFT JOIN people p ON ${today}::date > p.cohort_day + d.days
    GROUP BY d.days ORDER BY d.days
  `);
}
