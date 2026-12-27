"use client";
// Una sola pantalla: lo que tenés, lo que cobrás y qué día. Con eso Inicio ya muestra cuánto queda.
// Los gastos fijos, las otras cuentas y las funciones se completan después, desde la app.
import { useState } from "react";
import { ActionForm, Submit } from "@/components/forms";
import { finishOnboardingAction } from "@/app/actions/app";
import { COUNTRIES, CURRENCIES, countryByCode, currencyName, symbolOf } from "@/lib/countries";
import { Icon } from "@/components/icons";
import { LogoMark } from "@/components/logo-mark";

export function Onboarding({ firstName, guessCountry, detected }: { firstName: string; guessCountry: string; detected: boolean }) {
  const [country, setCountry] = useState(guessCountry);
  const [currency, setCurrency] = useState(countryByCode(guessCountry).currency);
  const [editPlace, setEditPlace] = useState(!detected);
  const [varies, setVaries] = useState(false);
  const symbol = symbolOf(currency);
  return (
    <div className="nx obx">
      <header className="obx-top"><span className="lp-brand"><LogoMark /><b className="wordmark">somosguafra</b></span></header>
      <ActionForm action={finishOnboardingAction} className="obx-one">
        <main className="obx-body">
          <div>
            <h1>Hola{firstName ? `, ${firstName}` : ""}</h1>
            <p className="lead">Con estos datos te decimos cuánto podés gastar hasta tu próximo cobro.</p>
          </div>
          <label className="field">¿Cuánta plata tenés hoy?
            <span className="obx-money"><em>{symbol}</em><input name="balance" inputMode="decimal" autoComplete="off" placeholder="0" aria-describedby="ob-balance-help" /></span>
            <small id="ob-balance-help" className="hint">Entre el banco, la billetera virtual y el efectivo. Puede ser aproximado.</small>
          </label>
          {!varies && (
            <div className="obx-pay">
              <label className="field">¿Cuánto cobrás por mes?
                <span className="obx-money"><em>{symbol}</em><input name="income" inputMode="decimal" autoComplete="off" placeholder="0" /></span>
              </label>
              <label className="field">¿Qué día?<input name="payday" inputMode="numeric" autoComplete="off" maxLength={2} placeholder="1 a 31" /></label>
            </div>
          )}
          <label className="simtg obx-varies"><input type="checkbox" name="varies" checked={varies} onChange={(e) => setVaries(e.target.checked)} /><span>Mis ingresos cambian o no tengo un día fijo</span></label>
          {varies && <p className="hint">No hay problema: te mostramos cuánto te queda hasta fin de mes y cargás cada cobro cuando entra.</p>}
          <Submit className="btn pri obx-go" pending="Calculando…">Ver cuánto me queda</Submit>
          <Submit className="lnk obx-later" pending="Saltar y mirar la app" name="skip" value="1">Saltar y mirar la app</Submit>
          {editPlace ? (
            <div className="obx-two">
              <label className="field">País<select name="country" value={country} onChange={(e) => { setCountry(e.target.value); setCurrency(countryByCode(e.target.value).currency); }}>{COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
              <label className="field">Moneda<select name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.code})</option>)}</select></label>
            </div>
          ) : (
            <p className="obx-place">
              <input type="hidden" name="country" value={country} /><input type="hidden" name="currency" value={currency} />
              {countryByCode(country).name} · {currencyName(currency)} <button type="button" className="lnk" onClick={() => setEditPlace(true)}>Cambiar</button>
            </p>
          )}
          <p className="obx-safe"><Icon name="lock" />Nunca te pedimos la clave del banco.</p>
        </main>
      </ActionForm>
    </div>
  );
}
