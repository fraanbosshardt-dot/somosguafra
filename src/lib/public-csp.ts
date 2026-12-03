import { createHash } from "node:crypto";
import { PREFERENCE_SCRIPT } from "./preference-script";

// Ensayo local: registra infracciones en la consola, sin bloquear ni transmitir reportes.
// No usar como política aplicada: los scripts de hidratación de Next aún requieren revisión.
export function publicCspObservation(enabled: string | undefined) {
  if (enabled !== "true") return [];
  const preferenceHash = createHash("sha256").update(PREFERENCE_SCRIPT).digest("base64");
  return ["/", "/precios", "/funciones", "/contacto", "/terminos", "/privacidad", "/reembolsos", "/cookies"].map(source => ({
    source,
    headers: [{ key: "Content-Security-Policy-Report-Only", value: `script-src 'self' 'sha256-${preferenceHash}'; object-src 'none'; base-uri 'self'` }],
  }));
}
