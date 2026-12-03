// Descargas para el contador: clientes o pagos en CSV (se abre con Excel). Solo dueños, y queda registrado.
import { getAdmin, adminAudit } from "@/lib/auth/admin";
import { can } from "@/server/admin-team";
import { getDb } from "@/lib/db";
import { exportAdminCsv } from "@/server/admin-export";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const admin = await getAdmin();
  if (!admin || !can(admin.role, "owner")) return new Response("No autorizado", { status: 403 });
  const { kind } = await params;
  const db = getDb();
  if (kind !== "usuarios" && kind !== "finanzas" && kind !== "pagos") return new Response("No existe", { status: 404 });
  const body = await exportAdminCsv(db, kind);
  await adminAudit(admin, "admin.export", { meta: { kind } });
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="somosguafra-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
