"use client";
import { useState } from "react";
import { goalHorizon } from "@/lib/goal-horizon";
import { formatMoney } from "@/lib/money";
import { updateGoalPlanAction } from "@/app/actions/modules";


// Simula el aporte mensual: muestra cuándo llegarías y permite guardarlo.
export function GoalSim({ goalId, left, planned, currency, today }: { goalId: string; left: number; planned: number; currency: string; today: string }) {
  const [v, setV] = useState(planned);
  const max = Math.max(Math.round(planned * 3), Math.round(left / 2), 1000);
  const horizon = goalHorizon(left, v, today);
  return (
    <form action={updateGoalPlanAction} className="goal-sim">
      <input type="hidden" name="goalId" value={goalId} />
      <input type="hidden" name="monthly" value={String(v)} />
      <span>Si aportás <b className="num" style={{ color: "var(--fg)" }}>{formatMoney(v, currency)}</b> por mes, <b style={{ color: "var(--fg)" }}>{horizon}</b>.</span>
      <input type="range" min={0} max={max} step={0.01} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label="Aporte mensual" />
      <div className="goal-sim-row"><label className="field goal-contribution-field">Aporte mensual<span className="goal-contribution-input"><span aria-hidden="true">{currency}</span><input type="number" min="0" max={max} step="0.01" value={v} aria-label={`Aporte mensual en ${currency}`} onChange={(e) => setV(Math.min(max, Math.max(0, Number(e.target.value) || 0)))} /><span aria-hidden="true">por mes</span></span></label><button className="btn goal-contribution-save" type="submit" disabled={planned === v}>Guardar este aporte</button></div>
    </form>
  );
}
