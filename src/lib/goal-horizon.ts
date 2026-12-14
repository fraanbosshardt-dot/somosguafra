import { dec } from "./money";
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
// No se construyen fechas ilimitadas ni se redondea el aporte guardado.
export function goalHorizon(left: number, monthly: number, today: string): string {
  if (!Number.isFinite(left) || !Number.isFinite(monthly) || monthly < 0) return "revisá el aporte";
  if (left <= 0) return "ya alcanzaste la meta";
  if (monthly === 0) return "elegí un aporte para estimar la fecha";
  const months = dec(left).div(monthly).ceil().toNumber();
  if (months > 600) return "la estimación supera los 50 años; probá un aporte mayor";
  const [year, month] = today.split("-").map(Number);
  const when = new Date(Date.UTC(year, month - 1 + months, 1));
  if (!Number.isFinite(when.getTime())) return "revisá la fecha de inicio";
  return `llegás en ${MONTHS[when.getUTCMonth()]} ${when.getUTCFullYear()}`;
}
