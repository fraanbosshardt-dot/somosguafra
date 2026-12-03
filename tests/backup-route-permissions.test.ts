import { beforeEach, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({ role: "VIEWER", db: { communicationPreference: { findUnique: vi.fn(async () => null) } }, backup: vi.fn(async () => JSON.stringify({ version: 2 })), audit: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireWorkspace: vi.fn(async () => ({ user: { id: "synthetic-user" }, workspace: { id: "synthetic-workspace" }, membership: { role: fixture.role } })), audit: fixture.audit }));
vi.mock("@/lib/db", () => ({ getDb: () => fixture.db }));
vi.mock("@/server/io", () => ({ exportBackup: fixture.backup }));
import { GET } from "@/app/app/exportar/respaldo/route";
beforeEach(() => { vi.clearAllMocks(); });
it.each([["OWNER", true], ["EDITOR", false], ["VIEWER", false]] as const)("el respaldo calcula permiso de facturación desde la membresía %s", async (role, billing) => {
  fixture.role = role;
  const response = await GET();
  expect(response.status).toBe(200);
  expect(fixture.backup).toHaveBeenCalledWith(fixture.db, "synthetic-workspace", billing);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(fixture.db.communicationPreference.findUnique).toHaveBeenCalledWith({ where: { userId: "synthetic-user" } });
});
