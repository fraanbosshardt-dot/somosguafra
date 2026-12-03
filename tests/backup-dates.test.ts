import { expect, it } from "vitest";
import { backupTemporalValue } from "@/lib/backup-dates";
it("no adivina la zona de una fecha de copia antigua", () => {
  expect(() => backupTemporalValue("2026-11-01T03:00:00.000Z", "timestamp without time zone")).toThrow("RESTORE_LEGACY_TIMEZONE");
  expect(() => backupTemporalValue(new Date("2026-11-01T03:00:00Z"), "date")).toThrow("RESTORE_LEGACY_TIMEZONE");
});
it("una zona de origen explícita recupera el reloj y día originales, incluso en una zona positiva", () => {
  expect(backupTemporalValue("2026-11-01T03:00:00.123Z", "timestamp without time zone", "America/Argentina/Buenos_Aires")).toBe("2026-11-01 00:00:00.123");
  expect(backupTemporalValue("2026-10-31T15:00:00.000Z", "date", "Asia/Tokyo")).toBe("2026-11-01");
});
it("el texto nativo de PostgreSQL y los instantes con zona no se reinterpretan", () => {
  for (const value of [null, "2026-11-01", "2026-11-01 12:34:56.123"]) expect(backupTemporalValue(value, "timestamp without time zone")).toBe(value);
  expect(backupTemporalValue("2026-11-01T03:00:00Z", "timestamp with time zone")).toBe("2026-11-01T03:00:00Z");
});
