// Un 0/NaN no debe hacer que pg elija silenciosamente otro tamaño de pool.
export function databasePoolMax(value: string | undefined): number {
  const raw = value?.trim();
  if (!raw) return 5;
  const count = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(count) || count < 1) {
    throw new Error("DB_POOL_MAX debe ser un entero mayor o igual a 1.");
  }
  return count;
}
