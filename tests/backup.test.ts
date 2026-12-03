import { randomBytes } from "node:crypto";
import type pg from "pg";
import { expect, it } from "vitest";
import { assertLocalRestore, decryptBackup, encryptBackup } from "@/lib/backup";
import { readSnapshot, restoreSnapshot } from "@/server/backup-store";
import { createWorkspaceForUser } from "@/server/workspace";
import { startTestDb } from "./helpers/testdb";
it("encrypted backups authenticate content and key, never falling back to plaintext", () => {
  const key = randomBytes(32).toString("base64"), input = { version: 1 as const, takenAt: "fixture", tables: { User: [{ email: "private@audit.invalid" }] } };
  const encoded = encryptBackup(input, key);
  expect(encoded).not.toContain("private@audit.invalid");
  expect(decryptBackup(encoded, key)).toEqual(input);
  expect(() => decryptBackup(encoded, randomBytes(32).toString("base64"))).toThrow();
  const changed = JSON.parse(encoded); changed.tag = randomBytes(16).toString("base64");
  expect(() => decryptBackup(JSON.stringify(changed), key)).toThrow();
  expect(() => encryptBackup(input, "")).toThrow("BACKUP_ENCRYPTION_KEY");
  expect(() => assertLocalRestore("postgresql://fake:fake@production.invalid/db")).toThrow("local");
});
it("restores the complete encrypted snapshot to an empty local database and refuses to overwrite it", async () => {
  const source = await startTestDb(), target = await startTestDb();
  // Exercise real PostgreSQL semantics directly in PGlite; its socket fixture multiplexes only one client.
  const client = (db: typeof source) => ({ query: async (sql: string, values?: unknown[]) => {
    const r = await db.sql.query(sql, values); return { rows: r.rows, rowCount: r.rows.length };
  } }) as unknown as pg.Client;
  const reader = client(source), writer = client(target);
  try {
    const user = await source.db.user.create({ data: { email: "restore@audit.invalid", name: "Fixture", passwordHash: "fixture" } });
    const w = await createWorkspaceForUser(source.db, user.id);
    await source.db.appSetting.create({ data: { key: "restore-json", value: { arrays: [1, 2], text: "fixture" } } });
    await source.db.$disconnect();
    const key = randomBytes(32).toString("base64");
    const snapshot = decryptBackup(encryptBackup(await readSnapshot(reader), key), key);
    const result = await restoreSnapshot(writer, snapshot);
    expect(result.rows).toBeGreaterThan(30);
    expect((await writer.query('SELECT email FROM "User" WHERE id=$1', [user.id])).rows[0]).toMatchObject({ email: "restore@audit.invalid" });
    expect((await writer.query('SELECT "extraCurrencies" FROM "Workspace" WHERE id=$1', [w.id])).rows[0]).toMatchObject({ extraCurrencies: [] });
    expect((await writer.query('SELECT value FROM "AppSetting" WHERE key=$1', ["restore-json"])).rows[0].value).toEqual({ arrays: [1, 2], text: "fixture" });
    await expect(restoreSnapshot(writer, snapshot)).rejects.toThrow("contiene datos");
    expect(Number((await writer.query('SELECT COUNT(*) AS n FROM "User"')).rows[0].n)).toBe(1);
  } finally { await source.stop(); await target.stop(); }
});
it("rolls back restored content corruption even when row counts match", async () => {
  const source = await startTestDb(), target = await startTestDb();
  const client = (fixture: typeof source, corrupt = false) => ({ query: async (sql: string, values?: unknown[]) => {
    const result = await fixture.sql.query(sql, values);
    if (corrupt && sql.startsWith('INSERT INTO "User"')) await fixture.sql.query('UPDATE "User" SET name=$1', ["altered"]);
    return { rows: result.rows, rowCount: result.rows.length };
  } }) as unknown as pg.Client;
  try {
    await source.db.user.create({ data: { email: "content@audit.invalid", name: "Original", passwordHash: "" } });
    await source.db.$disconnect();
    const snapshot = await readSnapshot(client(source));
    await expect(restoreSnapshot(client(target, true), snapshot)).rejects.toThrow("contenido restaurado de User");
    expect(Number((await target.sql.query<{ n: number }>('SELECT COUNT(*) AS n FROM "User"')).rows[0].n)).toBe(0);
    await expect(restoreSnapshot(client(target), snapshot)).resolves.toMatchObject({ tables: expect.any(Number) });
  } finally { await source.stop(); await target.stop(); }
});
it("requires a declared source timezone for legacy ISO timestamps and preserves their wall clock", async () => {
  const source = await startTestDb(), target = await startTestDb();
  const client = (fixture: typeof source) => ({ query: async (sql: string, values?: unknown[]) => {
    const result = await fixture.sql.query(sql, values); return { rows: result.rows, rowCount: result.rows.length };
  } }) as unknown as pg.Client;
  try {
    const user = await source.db.user.create({ data: { email: "legacy@audit.invalid", name: "Legacy", passwordHash: "", createdAt: new Date("2026-11-30T12:00:00Z") } });
    await source.db.$disconnect();
    const snapshot = await readSnapshot(client(source));
    delete snapshot.timestampEncoding;
    snapshot.tables.User[0].createdAt = "2026-11-30T15:00:00.000Z";
    await expect(restoreSnapshot(client(target), snapshot)).rejects.toThrow();
    expect(Number((await target.sql.query<{ n: number }>('SELECT COUNT(*) AS n FROM "User"')).rows[0].n)).toBe(0);
    await restoreSnapshot(client(target), snapshot, { legacyTimezone: "America/Argentina/Buenos_Aires" });
    const row = (await target.sql.query<{ value: string }>('SELECT "createdAt"::text AS value FROM "User" WHERE id=$1', [user.id])).rows[0];
    expect(row.value).toBe("2026-11-30 12:00:00");
  } finally { await source.stop(); await target.stop(); }
});
