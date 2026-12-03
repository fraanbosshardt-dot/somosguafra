import { expect, it } from "vitest";
import { databasePoolMax } from "@/lib/database-pool";
it("usa el valor por defecto para una variable ausente o vacía y respeta un límite explícito", () => {
  for (const value of [undefined, "", "  "]) expect(databasePoolMax(value)).toBe(5);
  expect(databasePoolMax("1")).toBe(1);
  expect(databasePoolMax(" 3 ")).toBe(3);
});
it("rechaza configuraciones que podrían desactivar el límite o activar un fallback inesperado", () => {
  for (const value of ["0", "-1", "NaN", "Infinity", "1.5", "1e2", "9007199254740992", "texto"]) expect(() => databasePoolMax(value)).toThrow("DB_POOL_MAX");
});
