import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startTestDb } from "./helpers/testdb";

let t: Awaited<ReturnType<typeof startTestDb>>;
const migrations = readdirSync("prisma/migrations").filter(name => /^\d+_/.test(name)).sort();
beforeAll(async () => {
  t = await startTestDb();
  // startTestDb aplica SQL en memoria; esta historia ficticia permite probar
  // migrate status sin utilizar migrate deploy ni una base externa.
  await t.sql.exec(`CREATE TABLE "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY, "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ, "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT, "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
  )`);
  for (const name of migrations) {
    const checksum = createHash("sha256").update(readFileSync(`prisma/migrations/${name}/migration.sql`)).digest("hex");
    await t.db.$executeRaw`INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count) VALUES (${randomUUID()}, ${checksum}, ${name}, now(), 1)`;
  }
  await t.db.user.create({ data: { name: "Canario ficticio", email: "deployment-status@audit.invalid", passwordHash: "disabled" } });
}, 60_000);
afterAll(async () => { await t?.stop(); });

async function run(script: string, args: string[], extra: Record<string, string> = {}) {
  // Liberar la conexión del adaptador antes de que el CLI abra la suya.
  await t.db.$disconnect();
  const env = { ...process.env, ...extra, DATABASE_URL: t.connectionString, RUST_LOG: "info" };
  // Sobrescribir explícitamente la URL evita que dotenv use la del workspace.
  return new Promise<{ code: number | null; output: string }>((resolveRun, reject) => {
    const child = spawn(process.execPath, [resolve(script), ...args], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", chunk => { output += chunk.toString(); });
    child.stderr.on("data", chunk => { output += chunk.toString(); });
    const timer = setTimeout(() => { child.kill(); reject(new Error("La consulta local de migraciones excedió el tiempo de prueba.")); }, 20_000);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => { clearTimeout(timer); resolveRun({ code, output }); });
  });
}
async function state() {
  const history = await t.db.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM "_prisma_migrations"`;
  return { history: Number(history[0].count), users: await t.db.user.count(), receipts: await t.db.operationReceipt.count() };
}
it("Prisma real reconoce historial completo y no cambia los datos", async () => {
  const before = await state();
  const result = await run("node_modules/prisma/build/index.js", ["migrate", "status"]);
  expect(result.code, result.output).toBe(0);
  expect(await state()).toEqual(before);
});
it("Prisma real detecta una migración pendiente sin aplicarla", async () => {
  const last = migrations.at(-1)!;
  await t.db.$executeRaw`DELETE FROM "_prisma_migrations" WHERE migration_name = ${last}`;
  const before = await state();
  const result = await run("node_modules/prisma/build/index.js", ["migrate", "status"]);
  expect(result.code).not.toBe(0);
  expect(result.output).toContain(last);
  expect(await state()).toEqual(before);
});
it("el ejecutable real rechaza preview antes de usar herramientas de base/build", async () => {
  const before = await state();
  const result = await run("scripts/vercel-build.mjs", [], { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "fix/fixture" });
  expect(result.code).toBe(1);
  expect(result.output).toContain("aislado");
  expect(result.output).not.toContain("Prisma schema");
  expect(await state()).toEqual(before);
});
