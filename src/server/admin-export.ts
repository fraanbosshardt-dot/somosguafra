import type { Db } from "./ledger";
import { effectivePlan } from "./plans";
import { csvCell } from "@/lib/csv-cell";

export type AdminExportKind = "usuarios" | "finanzas" | "pagos";
const line = (values: unknown[]) => values.map(v => csvCell(v instanceof Date ? v.toISOString().slice(0, 10) : v)).join(";");
async function collectCsv<T extends { id: string }>(header: string[], read: (cursor?: string) => Promise<T[]>, values: (row: T) => unknown[]) {
  const lines = [line(header)];
  let cursor: string | undefined;
  for (;;) {
    const rows = await read(cursor);
    for (const row of rows) lines.push(line(values(row)));
    if (rows.length < 500) return "\uFEFF" + lines.join("\r\n");
    cursor = rows[rows.length - 1].id;
  }
}

// Una instantánea consistente para todas las páginas. Se conserva el cuerpo
// final del archivo en memoria, pero no todas las entidades Prisma y relaciones.
export function exportAdminCsv(db: Db, kind: AdminExportKind) {
  return db.$transaction(async tx => {
    if (kind === "usuarios") return collectCsv(
      ["Nombre", "Correo", "País", "Plan", "Alta", "Último uso", "Estado"],
      cursor => tx.user.findMany({ where: { deletedAt: null }, include: { memberships: { take: 1, orderBy: { createdAt: "asc" }, include: { workspace: { include: { subscription: true } } } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 500, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) }),
      u => { const ws = u.memberships[0]?.workspace; return [u.name, u.email, ws?.country, effectivePlan(ws?.subscription) === "PRO" ? "Pro" : "Gratis", u.createdAt, u.lastSeenAt, u.suspendedAt ? "Suspendida" : "Activa"]; },
    );
    if (kind === "finanzas") return collectCsv(
      ["Pago", "Contrato", "Fecha aprobación", "Estado", "Moneda", "Bruto", "Devuelto", "Cargos informados", "Neto informado", "Liberación prevista", "Estado liberación", "Última sincronización"],
      cursor => tx.invoice.findMany({ where: { workspace: { excludeFromMetrics: false } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 500, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) }),
      i => [i.paymentId ?? i.providerRef, i.agreementRef, i.paidAt, i.status, i.currency, i.amount.toString(), i.refundedAmount.toString(), i.feeAmount?.toString(), i.netAmount?.toString(), i.releaseAt, i.releaseStatus, i.financialSyncedAt],
    );
    return collectCsv(
      ["Fecha", "Cliente", "Correo", "Importe", "Moneda", "Estado", "Referencia"],
      cursor => tx.invoice.findMany({ include: { workspace: { include: { members: { take: 1, include: { user: { select: { email: true, name: true } } } } } } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 500, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) }),
      i => [i.paidAt ?? i.createdAt, i.workspace.members[0]?.user.name, i.workspace.members[0]?.user.email, i.amount.toString().replace(".", ","), i.currency, i.status, i.providerRef],
    );
  }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
}
