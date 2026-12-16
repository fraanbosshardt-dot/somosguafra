// Importe de la carga rápida: se escribe tecla por tecla, con coma para los centavos.

// Suma una tecla al importe escrito ("1234,5"): parte entera hasta 11 cifras y hasta 2 decimales.
export function typeAmount(a: string, k: string): string {
  if (k === "del") return a.slice(0, -1);
  if (k === ",") return a.includes(",") ? a : (a || "0") + ",";
  const [int, dec] = a.split(",");
  if (dec !== undefined) return `${int},${(dec + k).slice(0, 2)}`;
  return (int + k).replace(/^0+/, "").slice(0, 11);
}
// "1234,5" → "1.234,5" para mostrar; respeta la coma mientras se escribe.
export function showAmount(a: string): string {
  if (!a) return "0";
  const [int, dec] = a.split(",");
  const body = Number(int || "0").toLocaleString("es-AR");
  return dec === undefined ? body : `${body},${dec}`;
}
