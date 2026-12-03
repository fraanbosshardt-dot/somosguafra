import "server-only";
import { cache } from "react";
import { requireWorkspace } from "./session";
import { getDb } from "@/lib/db";
import { systemSettings } from "@/server/settings";
import { roleFor } from "@/server/admin-team";
import { prepareWorkspace } from "@/server/workspace-preparation";

// Contexto de lectura de las pantallas de la app; no se usa en mutaciones.
export const requireAppContext = cache(async () => {
  const ctx = await requireWorkspace();
  const db = getDb();
  const [sys, role] = await Promise.all([systemSettings(db), roleFor(db, ctx.user.email)]);
  // Conserva el acceso del equipo durante mantenimiento. Un cliente normal
  // recibe la pantalla de mantenimiento del layout sin iniciar la preparación.
  if (!sys.maintenance || role) await prepareWorkspace(db, ctx.workspace.id);
  return { ...ctx, sys, role };
});
