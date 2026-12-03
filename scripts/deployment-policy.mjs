// No leer .env aquí: este control debe ejecutarse antes de instalar/compilar.
export function deploymentDecision(env) {
  if (env.VERCEL_ENV !== "production") return { allowed: false, reason: "Las vistas previas están deshabilitadas hasta tener un entorno aislado." };
  if (env.VERCEL_GIT_COMMIT_REF && env.VERCEL_GIT_COMMIT_REF !== "main") return { allowed: false, reason: "Los despliegues Git productivos deben provenir de main." };
  return { allowed: true, reason: "Contexto productivo permitido; se verificará el estado de las migraciones antes de compilar." };
}
