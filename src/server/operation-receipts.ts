import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { UserError } from "./ledger";

export function requireOperationKey(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new UserError("Actualizá la pantalla antes de registrar la operación. No se guardó ningún movimiento.");
  }
  return value.toLowerCase();
}

// El llamador ya posee lockWorkspace y mantiene todas las escrituras en tx.
// No vencer recibos automáticamente: un reintento antiguo tampoco debe duplicar.
export async function beginOperation(tx: Prisma.TransactionClient, workspaceId: string, kind: string, key: string | undefined, payload: unknown) {
  if (key === undefined) return null; // Compatibilidad con llamadas internas anteriores.
  key = requireOperationKey(key);
  const payloadHash = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  const previous = await tx.operationReceipt.findUnique({ where: { workspaceId_key: { workspaceId, key } } });
  if (previous && (previous.kind !== kind || previous.payloadHash !== payloadHash)) {
    throw new UserError("Los datos cambiaron o esta clave pertenece a otra operación. Actualizá la pantalla antes de continuar.");
  }
  const result = previous?.result;
  if (previous && (!result || typeof result !== "object" || Array.isArray(result))) throw new Error("Invalid operation receipt result");
  return { workspaceId, kind, key, payloadHash, previous: result as Prisma.JsonObject | undefined };
}

export async function finishOperation(tx: Prisma.TransactionClient, receipt: Awaited<ReturnType<typeof beginOperation>>, result: Prisma.InputJsonObject) {
  if (!receipt) return;
  const { workspaceId, key, kind, payloadHash } = receipt;
  await tx.operationReceipt.create({ data: { workspaceId, key, kind, payloadHash, result } });
}
