// Funciones que cada espacio puede prender o apagar, y qué incluye cada plan.
export type ModuleKey =
  | "tipos" | "tarjetas" | "deudas" | "calendario" | "flujo" | "presupuestos" | "objetivos" | "simulador"
  | "inversiones" | "activos" | "informes" | "alertas" | "reglas" | "cereal";

export const MODULES: { key: ModuleKey; name: string; description: string; default: boolean; pro?: boolean }[] = [
  { key: "tipos", name: "Pestañas de ingresos, gastos y transferencias", description: "Dentro de Movimientos, una pestaña para cada tipo.", default: true },
  { key: "tarjetas", name: "Tarjetas de crédito", description: "Resúmenes, pago mínimo y compras en cuotas.", default: true },
  { key: "deudas", name: "Deudas y préstamos", description: "Cronogramas, cancelación anticipada y orden de pago.", default: true },
  { key: "calendario", name: "Calendario", description: "Vista mensual de cobros y pagos.", default: true },
  { key: "flujo", name: "Flujo de caja", description: "Cuánto vas a tener mes a mes.", default: true },
  { key: "presupuestos", name: "Presupuestos", description: "Límites de gasto por categoría.", default: true },
  { key: "objetivos", name: "Objetivos de ahorro", description: "Metas con el aporte mensual que necesitás.", default: true },
  { key: "simulador", name: "Simulador", description: "¿Puedo comprarlo en cuotas? y escenarios (Pro), sin tocar tus datos.", default: true },
  { key: "inversiones", name: "Inversiones y patrimonio", description: "Cartera, rendimientos y patrimonio neto.", default: true },
  { key: "activos", name: "Bienes", description: "Inmuebles, vehículos y otros bienes, dentro de Patrimonio.", default: false },
  { key: "informes", name: "Informes y estadísticas", description: "Reportes y comparativos.", default: false, pro: true },
  { key: "alertas", name: "Alertas y consejos", description: "Avisos de vencimientos, meses en rojo y deudas caras.", default: true },
  { key: "reglas", name: "Reglas recurrentes", description: "Sueldos, servicios y cuotas que se repiten solos.", default: true },
  { key: "cereal", name: "Agro: ventas de granos", description: "Quintales o toneladas, precio por tonelada, impuestos y descuentos.", default: false, pro: true },
];

export type ModuleState = Record<ModuleKey, boolean>;

export function defaultModules(): ModuleState {
  return Object.fromEntries(MODULES.map((m) => [m.key, m.default])) as ModuleState;
}

export function readModules(json: unknown): ModuleState {
  const base = defaultModules();
  if (json && typeof json === "object") {
    for (const m of MODULES) {
      const v = (json as Record<string, unknown>)[m.key];
      if (typeof v === "boolean") base[m.key] = v;
    }
  }
  return base;
}

// Con qué arranca una cuenta nueva: lo de todos los días. El resto se prende en Configuración → Funciones.
export function starterModules(): ModuleState {
  const on: ModuleKey[] = ["tipos", "reglas", "alertas", "flujo", "calendario", "tarjetas", "deudas", "presupuestos", "objetivos", "simulador"];
  return Object.fromEntries(MODULES.map((m) => [m.key, on.includes(m.key)])) as ModuleState;
}

export { PLAN_FEATURES, FREE_LIMITS } from "./plan-features";
