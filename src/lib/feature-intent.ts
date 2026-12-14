export const FEATURE_COOKIE = "somosguafra_feature";
export const FEATURE_DESTINATIONS = {
  cuotas: { path: "/app/simulador", label: "Calculadora de cuotas" },
  presupuesto: { path: "/app/presupuestos", label: "Presupuestos" },
  objetivos: { path: "/app/objetivos", label: "Objetivos de ahorro" },
  deudas: { path: "/app/deudas", label: "Deudas y préstamos" },
  inversiones: { path: "/app/inversiones", label: "Inversiones" },
  cuentas: { path: "/app/cuentas", label: "Cuentas y monedas" },
} as const;
export function featureIntent(value: unknown) {
  return typeof value === "string" && Object.hasOwn(FEATURE_DESTINATIONS, value) ? FEATURE_DESTINATIONS[value as keyof typeof FEATURE_DESTINATIONS] : null;
}
