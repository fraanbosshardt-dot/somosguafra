// Mitigación al abrir el CSV en una planilla; no garantiza cómo lo volverá
// a guardar o reinterpretar otro programa. Los importes negativos siguen siendo números.
export const csvCell = (value: unknown) => {
  const s = String(value ?? "");
  const dangerous = /^[=+@\t\r\n＝＋－＠]/.test(s) || /^-(?![\d.,]+$)/.test(s);
  return `"${(dangerous ? `'${s}` : s).replace(/"/g, '""')}"`;
};
