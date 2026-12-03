// Las copias antiguas podían convertir un timestamp SIN zona en un Date de JS.
// Al serializarlo se perdía la zona original del proceso. No debe adivinarse.
export function backupTemporalValue(value: unknown, type: string, legacyTimezone?: string): unknown {
  if (value === null || (type !== "timestamp without time zone" && type !== "date")) return value;
  const zoned = value instanceof Date || typeof value === "string" && /\d[T ]\d{2}:\d{2}.*(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.test(value);
  if (!zoned) return value;
  if (!legacyTimezone) throw Error("La copia contiene fechas antiguas sin zona de origen. Indicá RESTORE_LEGACY_TIMEZONE; no se puede adivinar una conversión segura.");
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw Error("La copia contiene una fecha inválida.");
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: legacyTimezone, calendar: "iso8601", numberingSystem: "latn", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", fractionalSecondDigits: 3, hourCycle: "h23" }).formatToParts(date);
  const p = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return type === "date" ? day : `${day} ${p.hour}:${p.minute}:${p.second}.${p.fractionalSecond}`;
}
