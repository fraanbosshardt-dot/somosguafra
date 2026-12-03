import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { deploymentDecision } from "../scripts/deployment-policy.mjs";
import { buildForVercel } from "../scripts/vercel-build.mjs";

const production = { VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main", DATABASE_URL: "postgresql://fixture.invalid/not-connected" };
for (const context of [undefined, "", "preview", "development", "staging"]) {
  test(`contexto ${String(context)} bloquea herramientas antes de acceder a la base`, () => {
    const calls = [];
    assert.throws(() => buildForVercel({ ...production, VERCEL_ENV: context }, (...args) => { calls.push(args); return 0; }), /aislado/);
    assert.deepEqual(calls, []);
  });
}
for (const branch of ["fix/cualquier-rama-nueva", "feature/preview", "develop"]) {
  test(`rama Git ${branch} no puede forzar un build productivo`, () => {
    const calls = [];
    assert.throws(() => buildForVercel({ ...production, VERCEL_GIT_COMMIT_REF: branch }, (...args) => { calls.push(args); return 0; }), /main/);
    assert.deepEqual(calls, []);
  });
}
test("producción sin URL explícita no cae en un .env local", () => {
  assert.throws(() => buildForVercel({ ...production, DATABASE_URL: "" }, () => assert.fail("No debe ejecutar herramientas")), /DATABASE_URL/);
});
test("una base pendiente o inaccesible detiene todo después de consultar estado", () => {
  const calls = [];
  assert.throws(() => buildForVercel(production, (tool, args) => { calls.push([tool, args]); return 1; }), /migraciones/);
  assert.deepEqual(calls, [["prisma", ["migrate", "status"]]]);
});
test("el build permitido sólo consulta estado, genera y compila; nunca migra", () => {
  const calls = [];
  buildForVercel(production, (tool, args) => { calls.push([tool, args]); return 0; });
  assert.deepEqual(calls, [["prisma", ["migrate", "status"]], ["prisma", ["generate"]], ["next", ["build"]]]);
});
test("un error al generar cliente no continúa con Next", () => {
  const calls = [];
  assert.throws(() => buildForVercel(production, (tool, args) => { calls.push([tool, args]); return args[0] === "generate" ? 1 : 0; }), /generar/);
  assert.equal(calls.length, 2);
});
test("un error de compilación se propaga", () => {
  assert.throws(() => buildForVercel(production, tool => tool === "next" ? 1 : 0), /compilación/);
});
for (const [env, expected] of [[{ VERCEL_ENV: "preview" }, 0], [{ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "main" }, 1], [{ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_REF: "fix/otra" }, 0]]) {
  test(`ignoreCommand real devuelve ${expected} para ${JSON.stringify(env)}`, () => {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/ignore-vercel-build.mjs", import.meta.url))], { env, encoding: "utf8", windowsHide: true });
    assert.equal(result.status, expected);
    assert.equal(deploymentDecision(env).allowed, expected === 1);
  });
}
