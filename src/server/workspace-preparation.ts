import type { Db } from "./ledger";
import { todayIn } from "@/lib/dates";
import { readModules } from "@/lib/modules";
import { materialize } from "./recurring";
import { closeStatements } from "./cards";
import { coverOlderSales } from "./grain";
import { MATERIALIZE_DAYS } from "./forecast";

export function needsPreparation(kept: Date | null, timezone: string, now: Date): boolean {
  return !kept || kept > now
    || todayIn(timezone, kept).getTime() !== todayIn(timezone, now).getTime()
    || now.getTime() - kept.getTime() >= 15 * 60_000;
}

// Sólo agrupa llamadas del mismo cliente/proceso. La integridad entre instancias
// depende de las transacciones, bloqueos y claves únicas de cada operación.
// No se guardan resultados ni datos del espacio en una caché permanente.
const inFlight = new WeakMap<Db, Map<string, Promise<void>>>();

export async function prepareWorkspace(db: Db, workspaceId: string): Promise<void> {
  let pending = inFlight.get(db);
  if (!pending) { pending = new Map(); inFlight.set(db, pending); }
  // Después de esperar se relee la marca: puede haber cambiado el día local.
  while (pending.has(workspaceId)) await pending.get(workspaceId);
  const work = runPreparation(db, workspaceId);
  pending.set(workspaceId, work);
  try { await work; }
  finally { if (pending.get(workspaceId) === work) pending.delete(workspaceId); }
}

async function runPreparation(db: Db, workspaceId: string): Promise<void> {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { housekeptAt: true, timezone: true, modules: true } });
  const started = new Date(Date.now());
  if (!needsPreparation(ws.housekeptAt, ws.timezone, started)) return;
  const today = todayIn(ws.timezone, started);
  await materialize(db, workspaceId, new Date(today.getTime() + MATERIALIZE_DAYS * 864e5));
  await closeStatements(db, workspaceId, today);
  if (readModules(ws.modules).cereal) await coverOlderSales(db, workspaceId, today);
  // Marcar el inicio del período preparado evita dar por trabajado el día nuevo
  // si se cruzó medianoche. Otra instancia no puede hacer retroceder la marca.
  await db.workspace.updateMany({ where: { id: workspaceId, OR: [{ housekeptAt: null }, { housekeptAt: { lt: started } }] }, data: { housekeptAt: started } });
}
