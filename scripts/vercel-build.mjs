import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deploymentDecision } from "./deployment-policy.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function runTool(tool, args, env) {
  const cli = tool === "prisma" ? "node_modules/prisma/build/index.js" : "node_modules/next/dist/bin/next";
  const result = spawnSync(process.execPath, [resolve(root, cli), ...args], { cwd: root, env, stdio: "inherit", windowsHide: true });
  return result.status ?? 1;
}

export function buildForVercel(env, run = (tool, args) => runTool(tool, args, env)) {
  const decision = deploymentDecision(env);
  if (!decision.allowed) throw new Error(decision.reason);
  if (!env.DATABASE_URL?.trim()) throw new Error("Falta DATABASE_URL explícita. No se usará una configuración local implícita para este despliegue.");
  // Nunca ejecutar migrate deploy en un build. Una migración pendiente detiene
  // la publicación hasta que el release aprobado la aplique por separado.
  if (run("prisma", ["migrate", "status"]) !== 0) throw new Error("No se pudo verificar la base o hay migraciones pendientes/divergentes. Revisá el release antes de compilar; no se aplicó ninguna migración.");
  if (run("prisma", ["generate"]) !== 0) throw new Error("No se pudo generar el cliente de la base.");
  if (run("next", ["build"]) !== 0) throw new Error("La compilación no terminó correctamente.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { buildForVercel(process.env); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
