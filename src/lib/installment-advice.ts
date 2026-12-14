export function installmentAdvice(income: number, fixed: number) {
  return income <= fixed
    ? "Tus gastos fijos ya alcanzan o superan tus ingresos. Revisá esos importes antes de sumar una compra."
    : "Compará una compra menor o más cuotas, si no aumenta el costo total.";
}
