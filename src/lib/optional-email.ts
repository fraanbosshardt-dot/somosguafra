export const OPTIONAL_EMAIL_SETTINGS = "optional-email.v1";
export const OPTIONAL_EMAIL_WEEK_MS = 7 * 864e5;
export const OPTIONAL_EMAIL_DAILY_LIMIT = 10;
export type OptionalEmailSettings = { enabled: boolean; tips: boolean; news: boolean };
export const DEFAULT_OPTIONAL_EMAIL: OptionalEmailSettings = { enabled: true, tips: true, news: true };
export function optionalEmailHours(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const day = parts.find(p=>p.type==="weekday")?.value;
  const hour = Number(parts.find(p=>p.type==="hour")?.value);
  return !["Sat","Sun"].includes(day ?? "") && hour >= 9 && hour < 17;
}
export function optionalEmailKind(key: string) {
  const match = /^marketing\/([a-zA-Z0-9_-]{1,100})\/(setup|first-use|news)(?:\/([a-zA-Z0-9_-]{1,100}))?$/.exec(key);
  if (!match || (match[2] === "news") !== Boolean(match[3])) return null;
  return { userId: match[1], kind: match[2] as "setup" | "first-use" | "news", newsId: match[3] ?? null };
}
