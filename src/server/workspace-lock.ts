import type { Prisma, PrismaClient } from "@/generated/prisma/client";

export type DataClient = PrismaClient | Prisma.TransactionClient;

// Reutilizar una transacción existente permite componer operaciones del libro
// sin confirmar una parte antes que el resto. El error debe propagarse al dueño.
export function inTransaction<T>(db: DataClient, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return "$transaction" in db ? db.$transaction(work) : work(db);
}

// El mismo bloqueo se usa para conciliaciones, escrituras del libro y cupos.
// Siempre se toma antes de bloquear una obligación u otro registro del espacio.
export async function lockWorkspace(tx: Pick<Prisma.TransactionClient, "$queryRaw">, workspaceId: string) {
  await tx.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
}
