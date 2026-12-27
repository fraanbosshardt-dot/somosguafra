"use client";
// Justo debajo de "te queda": mientras no haya gastos fijos, el número parece más alto de lo que es.
import { useState } from "react";
import { ActionForm, OnceButton, Submit } from "./forms";
import { addBillsAction, noBillsAction } from "@/app/actions/app";

type Bill = { id: number; name: string };
const COMMON = ["Alquiler", "Expensas", "Luz", "Gas", "Internet", "Celular"];

export function FixedBills({ symbol }: { symbol: string }) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [next, setNext] = useState(1);
  const add = (name: string) => {
    setBills((p) => [...p, { id: next, name }]);
    setNext(next + 1);
    setTimeout(() => document.getElementById(`bill-${name ? "amount" : "name"}-${next}`)?.focus(), 30);
  };
  return (
    <section id="gastos-fijos" className="card fixed-bills" aria-labelledby="fixed-bills-title">
      <h2 id="fixed-bills-title">Este número todavía no descuenta tus gastos fijos</h2>
      <p className="sub">Tocá los que pagás todos los meses. El monto puede ser aproximado.</p>
      <div className="chips">
        {COMMON.filter((n) => !bills.some((b) => b.name === n)).map((n) => <button type="button" key={n} className="btn sm" onClick={() => add(n)}>+ {n}</button>)}
        <button type="button" className="btn sm" onClick={() => add("")}>+ Otro</button>
      </div>
      {bills.length > 0 ? (
        <ActionForm action={addBillsAction} className="fixed-bills-form">
          {bills.map((b) => (
            <div className="fixed-bill" key={b.id}>
              <label className="field">Gasto<input id={`bill-name-${b.id}`} name="billName" defaultValue={b.name} placeholder="Ej.: Colegio" maxLength={40} /></label>
              <label className="field">Monto ({symbol})<input id={`bill-amount-${b.id}`} name="billAmount" inputMode="decimal" autoComplete="off" placeholder="0" /></label>
              <label className="field">Vence el día<input name="billDay" inputMode="numeric" autoComplete="off" maxLength={2} placeholder="1 a 31" /></label>
              <button type="button" className="btn ghost sm" aria-label={`Quitar ${b.name || "este gasto"}`} onClick={() => setBills((p) => p.filter((x) => x.id !== b.id))}>Quitar</button>
            </div>
          ))}
          <div><Submit>Descontar del total</Submit></div>
        </ActionForm>
      ) : (
        <form action={noBillsAction}><OnceButton className="lnk">No tengo gastos fijos</OnceButton></form>
      )}
    </section>
  );
}
