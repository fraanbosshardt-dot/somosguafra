import Link from "next/link";
import { Reveal } from "@/components/landing-fx";
import { CuotasDemo, DemoTabs, PriceSwitch, QuedaDemo } from "@/components/landing-demo";
import { LandingSky } from "@/components/landing-sky";
import { MonthStory } from "@/components/landing-month";
import { LandingMotion } from "@/components/landing-motion";
import { Showcase } from "@/components/landing-show";
import { FaqList } from "@/components/landing-faq";
import { LogoMark } from "@/components/logo-mark";
import { PlanAware } from "@/components/plan-aware";
import { Aurora, ScrollFx } from "@/components/landing-scrollfx";
import { PublicShell } from "@/components/public-shell";
import { AppCta, SubscribeCta } from "@/components/app-cta";
import { getDb } from "@/lib/db";
import { planSettings, planFeatures, priceLabel, PRICES_DEFAULT } from "@/server/plans";
import { jsonLd, SITE } from "@/lib/seo";
import { BRAND } from "@/lib/brand";
import { TESTIMONIALS } from "@/lib/testimonials";

// Se sirve desde caché y se renueva sola cada 10 minutos: abre al instante.
export const revalidate = 600;

const N = BRAND.name;
const svg = (d: string, extra?: React.ReactNode) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} />{extra}</svg>;
const CHECK = svg("M5 12l5 5L20 7");


const STRIP = ["Pesos y dólares", "Tarjetas en cuotas", "Préstamos", "Servicios y alquiler", "Sueldo o cobros variables", "Objetivos de ahorro"];

// Comparación orientativa: la proyección depende de lo que se carga o importa.
const VS: [string, string, string, string][] = [
  ["Todas tus cuentas y tarjetas juntas", "A mano", "Varía", "Sí"],
  ["Cuotas repartidas mes a mes", "Con fórmulas", "Varía", "Sí"],
  ["Cuánto podés gastar hasta el cobro", "Con fórmulas", "Varía", "Sí"],
  ["Avisos antes de que un mes quede en rojo", "Con fórmulas", "Varía", "Sí"],
  ["Cómo vienen los próximos meses", "Con fórmulas", "Varía", "Sí"],
  ["Pesos y dólares juntos", "Con fórmulas", "Varía", "Sí"],
];
const SAFE: [React.ReactNode, string, string][] = [
  [svg("M6 10V7a6 6 0 0 1 12 0v3M5 10h14v11H5z"), "Sin claves del banco", "No nos conectamos a tu banco ni te pedimos sus contraseñas. Nunca."],
  [svg("M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4"), "Verificación en dos pasos", "Sumá un código del celular a tu contraseña, o ingresá con Google."],
  [svg("M4 12h16M12 4a12 12 0 0 1 0 16M12 4a12 12 0 0 0 0 16"), "Conexión segura", "Tus datos viajan protegidos y cada acceso de nuestro equipo queda registrado."],
  [svg("M12 3v12M7 10l5 5 5-5M5 21h14"), "Tus datos son tuyos", "Descargalos o borrá tu cuenta cuando quieras. No los vendemos."],
];
const FAQ: [string, string][] = [
  [`¿${N} se conecta con mi banco?`, "No. Cargás tus saldos y movimientos, importás un archivo de tu banco (CSV) o, con Pro, subís el resumen de la tarjeta en PDF. Nunca te pedimos la contraseña de tu banco."],
  ["¿Es gratis de verdad?", "Sí. El plan Gratis incluye casi todo, no vence y no pide tarjeta. Pro suma funciones avanzadas y lo probás 14 días gratis."],
  ["¿Sirve si mis ingresos cambian todos los meses?", "Sí. Cargás un monto estimado y, cuando cobrás, ponés lo que realmente entró y la fecha."],
  ["¿Las compras con tarjeta se cuentan dos veces?", "No. La compra es el gasto. Pagar el resumen es pasar plata de tu cuenta a la tarjeta, así que no suma otra vez."],
  ["¿Puedo usarlo en el celular?", "Sí. Funciona en cualquier navegador y se instala como app en la pantalla de inicio, sin pasar por la tienda."],
  ["¿Sirve en mi país y con mi moneda?", "Sí. Elegís tu país y tu moneda al registrarte, y podés usar pesos y dólares a la vez. La cotización se actualiza sola."],
  ["¿Puedo invitar a alguien?", "Sí. Desde Configuración → Plan copiás tu link. Cuando la otra persona confirma su correo, termina la bienvenida y registra su primer movimiento, los dos reciben un mes de Pro."],
  ["¿Cómo cancelo Pro?", "Desde Configuración, cuando quieras. Dentro de los 10 días de contratarlo te devolvemos todo."],
];

// Un solo ejemplo para toda la web. Hoy es 9 de noviembre: hay $ 955.650 en las cuentas y, antes del cobro del 1 de
// diciembre, vencen Visa (312.500), alquiler (420.000) y luz (38.900): 771.400. Quedan 184.250, $ 8.375 por día en 22 días.
// Si cambiás un número, cambialo también en landing-demo, landing-month, landing-sky y brand (hay una prueba que lo controla).
const TOUR = [
  { tag: "Inicio", title: "Tu número del día", text: "Apenas abrís la app ves cuánto podés gastar hasta tu próximo cobro y cuánto te queda por día." },
  { tag: "Tarjetas", title: "Las cuotas, en su mes", text: "Cada compra en cuotas se reparte sola. Ves cuánto te llega en cada resumen, sin sumar a mano." },
  { tag: "Próximos pagos", title: "Lo que vence, por fecha", text: "Primero lo de esta semana y después lo que viene. Si algo se atrasa, también lo ves. Pagás o cobrás con un toque y se descuenta solo." },
  { tag: "Próximos meses", title: "Cómo terminan los próximos meses", text: "Lo que entra y lo que sale, mes por mes. Si alguno va a quedar en rojo, te avisa antes." },
];

function ScreenHome() {
  return (<div className="lx-pane">
    <div className="lx-hi"><div><small>Lunes 9 de noviembre</small><b>Hola, Martín</b></div><span>M</span></div>
    <div className="lx-hero-card"><small>Te queda hasta tu cobro del 1 de dic.</small><b>$ 184.250</b><small>Podés gastar $ 8.375 por día</small><i><i /></i></div>
    <div className="lx-list"><b>Esta semana</b>
      <div><span><b>12</b>nov</span><span>Resumen de Visa</span><b className="n">−$ 312.500</b></div>
      <div><span><b>15</b>nov</span><span>Alquiler</span><b className="n">−$ 420.000</b></div>
    </div>
  </div>);
}
function ScreenCards() {
  return (<div className="lx-pane">
    <div className="lx-hi"><div><small>Tarjetas</small><b>Visa · cerró el 5</b></div><span>V</span></div>
    <div className="lx-card-vis"><small>Resumen a pagar</small><b>$ 312.500</b><small>Vence el 12 de noviembre</small></div>
    <div className="lx-list"><b>Cuotas de este resumen</b>
      <div><span><b>3/12</b></span><span>Heladera</span><b>$ 48.300</b></div>
      <div><span><b>2/6</b></span><span>Zapatillas</span><b>$ 21.500</b></div>
      <div><span><b>5/18</b></span><span>Celular</span><b>$ 39.900</b></div>
    </div>
  </div>);
}
function ScreenNext() {
  return (<div className="lx-pane">
    <div className="lx-hi"><div><small>Pagos y deudas</small><b>Próximos pagos</b></div><span>P</span></div>
    <div className="lx-list"><b>Esta semana</b>
      <div><span><b>12</b>nov</span><span>Resumen de Visa</span><b className="n">−$ 312.500</b></div>
      <div><span><b>15</b>nov</span><span>Alquiler</span><b className="n">−$ 420.000</b></div>
    </div>
    <div className="lx-list"><b>Más adelante</b>
      <div><span><b>20</b>nov</span><span>Luz</span><b className="n">−$ 38.900</b></div>
      <div><span><b>1</b>dic</span><span>Sueldo</span><b className="p">+$ 1.250.000</b></div>
    </div>
  </div>);
}
function ScreenFlow() {
  const m: [string, number, boolean][] = [["nov", 46, false], ["dic", 72, false], ["ene", 30, true], ["feb", 58, false], ["mar", 64, false], ["abr", 80, false]];
  return (<div className="lx-pane">
    <div className="lx-hi"><div><small>Flujo de caja</small><b>Próximos meses</b></div><span>F</span></div>
    <div className="lx-flow">
      <div className="lx-flow-bars">{m.map(([l, h, r]) => <span key={l}><i className={r ? "r" : ""} style={{ height: `${h}%` }} /><small>{l}</small></span>)}</div>
      <div className="lx-flow-alert"><b>Enero viene justo</b><small>Te faltarían $ 62.000. Mirá qué podés mover.</small></div>
    </div>
  </div>);
}

function Phone() {
  return (
    <div className="lx-phone-wrap">
      <span className="lx-halo" aria-hidden="true" />
      <div className="lx-phone" role="img" aria-label={`La pantalla de Inicio de ${N} en un celular, con datos de ejemplo`}>
        <div className="lx-screen">
          <div className="lx-notch"><span /></div>
          <div className="lx-hi"><div><small>Lunes 9 de noviembre</small><b>Hola, Martín</b></div><span>M</span></div>
          <div className="lx-hero-card">
            <small>Te queda hasta tu cobro del 1 de dic.</small>
            <b data-count="184250" data-prefix="$ ">$ 184.250</b>
            <small>Podés gastar $ 8.375 por día</small>
            <i><i /></i>
          </div>
          <div className="lx-quick">{[["−", "Gasto"], ["+", "Ingreso"], ["⇄", "Pasar"], ["▤", "Cuotas"]].map(([s, l]) => <span key={l}><em>{s}</em>{l}</span>)}</div>
          <div className="lx-list">
            <b>Próximos pagos</b>
            {[["12", "nov", "Resumen de Visa", "−$ 312.500", "n"], ["15", "nov", "Alquiler", "−$ 420.000", "n"], ["20", "nov", "Luz", "−$ 38.900", "n"]].map(([d, m, t, v, c]) => (
              <div key={t}><span><b>{d}</b>{m}</span><span>{t}</span><b className={c}>{v}</b></div>
            ))}
          </div>
          <div className="lx-tabs"><span className="on">Inicio</span><span>Movimientos</span><span>Pagos</span><span>Más</span></div>
        </div>
      </div>
      <div className="lx-float a" aria-hidden="true"><span className="w">!</span><span><b>Vence en 3 días</b><small>Visa · $ 312.500</small></span></div>
      <div className="lx-float b" aria-hidden="true"><span className="g">{svg("M12 5v14M6 13l6 6 6-6")}</span><span><b>Próximo cobro · sueldo</b><small className="p">+$ 1.250.000 · 1 dic</small></span></div>
    </div>
  );
}

export default async function Landing() {
  const ps = await planSettings(getDb()).catch(() => ({ prices: PRICES_DEFAULT, pricesArs: null, freeAlso: [] }));
  const pm = priceLabel(ps, "monthly"), py = priceLabel(ps, "yearly");
  const PLAN_FEATURES = planFeatures(ps.freeAlso);
  const free = PLAN_FEATURES.filter((f) => f.plan === "free");
  const { pdfMonthlyLimit } = await import("@/server/settings");
  const pdfLimit = await pdfMonthlyLimit(getDb()).catch(() => 5);
  const pro = PLAN_FEATURES.filter((f) => f.plan === "pro");
  const plans = (price: string, period: string, cycle: "mensual" | "anual") => (
    <div className="lx-plans">
      <div className="lx-plan free" style={{ "--i": 0 } as React.CSSProperties}>
        <div><h3>Gratis</h3><p>Para ordenar tu plata del día a día.</p></div>
        <div className="lx-price"><b>$ 0</b><span>para siempre</span></div>
        <Link className="ws-btn" href="/registro" data-free-cta="">Crear cuenta gratis</Link>
        <p className="sub">Incluye hasta 5 cuentas y 3 objetivos de ahorro.</p><ul>{free.map((f) => <li key={f.name}>{CHECK}{f.name}</li>)}</ul>
      </div>
      <div className="lx-plan pro" style={{ "--i": 1 } as React.CSSProperties}>
        <span className="lx-reco">Recomendado</span>
        <div><h3>Pro</h3><p>Para mirar más lejos y cargar menos a mano.</p></div>
        {pm.amount > 0 ? <div className="lx-price"><b>{price}</b><span>ARS por {period}</span></div> : <div className="lx-price"><b style={{ fontSize: 28 }}>{price}</b></div>}
        <SubscribeCta className="ws-btn pri lx-shine" cycle={cycle === "anual" ? "yearly" : "monthly"} amount={cycle === "anual" ? py.amount : pm.amount}>Suscribirme a Pro{cycle === "anual" ? " por año" : ""}</SubscribeCta>
        {cycle === "mensual" && py.amount > 0 && <SubscribeCta className="lx-link checkout-yearly" cycle="yearly" amount={py.amount} upgradeLabel={`Pasar a anual: ${py.text} por año`} trialLabel={`Elegir Pro anual: ${py.text} por año`}>o pagá el año: {py.text}</SubscribeCta>}
        <p className="ws-fine">Se renueva cada {cycle === "anual" ? "año" : "mes"} con Mercado Pago hasta que canceles desde Mi plan. Si tenés un período gratuito vigente, el primer cobro se programa al finalizarlo. <Link href="/terminos">Ver condiciones</Link>.</p>
        <ul><li>{CHECK}Todo lo de Gratis</li>{pro.map((f) => <li key={f.name}>{CHECK}<span>{f.name}{f.name.includes("desde el PDF") ? ` (hasta ${pdfLimit} por mes)` : ""}{f.beta && <> <span className="lx-beta">Beta</span></>}</span></li>)}</ul>
      </div>
    </div>
  );
  const ld = [
    { "@context": "https://schema.org", "@type": "Organization", name: N, url: SITE.url, logo: `${SITE.url}/icon.svg`, contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: `${SITE.url}/contacto`, availableLanguage: "es" } },
    { "@context": "https://schema.org", "@type": "SoftwareApplication", name: N, url: SITE.url, applicationCategory: "FinanceApplication", operatingSystem: "Web, Android, iOS", inLanguage: "es", description: SITE.description,
      offers: [{ "@type": "Offer", name: "Gratis", price: "0", priceCurrency: "USD" }, { "@type": "Offer", name: "Pro", price: String(pm.amount), priceCurrency: pm.currency }] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
  return (
    // Igual para todos (sale de caché); "Ir a la app" se decide en el navegador.
    <PublicShell>
      <LandingMotion />
      <ScrollFx />
      {ld.map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={jsonLd(d)} />)}

      {/* Portada: fondo animado y desenfocado (hecho con código), título grande y el celular que asoma abajo */}
      <section className="lx-top lx-dark" data-sfx="">
        <LandingSky />
        <div className="ws-w lx-hero lx-hero-c">
          <div className="lx-copy">
            <a className="lx-news" href="#funciones"><span>Nuevo</span>Compará tus gastos con los del año pasado<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a>
            <h1 className="ws-h1 lx-h1"><span className="lx-line">Sabé cuánto podés gastar</span> <em className="lx-line">hasta tu próximo cobro.</em></h1>
            <p className="ws-lead">Anotás lo que tenés y lo que tenés que pagar. {N} hace la cuenta y te dice cuánto te queda, en total y por día.</p>
            <div className="lx-ctas">
              <AppCta className="ws-btn pri lx-big lx-shine" label="Empezar gratis" />
              <a className="ws-btn lx-big lx-ghost" href="#demo">Probalo sin registrarte</a>
            </div>
            <ul className="lx-trust"><li>{CHECK}Gratis para siempre</li><li>{CHECK}Sin tarjeta</li><li>{CHECK}Nunca te pedimos la clave del banco</li></ul>
          </div>
          <Phone />
        </div>
      </section>

      {/* Todo en un lugar: dos cintas cruzadas que se mueven siempre, para lados opuestos (y se aceleran con el scroll) */}
      <section className="lx-bands" aria-label="Todo en un lugar" data-sfx="">
        <div className="lx-band b1">
          <div className="lx-band-track">{[0, 1].map((d) => <div key={d} className="lx-band-set" aria-hidden={d === 1 || undefined}>{STRIP.map((t) => <span key={t}>{t}<em aria-hidden="true">✦</em></span>)}</div>)}</div>
        </div>
        <div className="lx-band b2" aria-hidden="true">
          <div className="lx-band-track">{[0, 1].map((d) => <div key={d} className="lx-band-set">{["Todo en un lugar", ...STRIP].reverse().map((t) => <span key={t}>{t}<em>●</em></span>)}</div>)}</div>
        </div>
      </section>

      {/* Funciones: una tarjeta grande con la app desenfocada atrás */}
      <section className="lx-fx" id="funciones" data-sfx="">
        <Aurora grid />
        <div className="ws-w ws-sec">
        <Reveal className="ws-head c"><p className="ws-eyebrow">Funciones</p><h2 className="ws-h2">Todo lo que hoy anotás a mano, pero que se calcula solo.</h2></Reveal>
        <Showcase items={TOUR} screens={[<ScreenHome key="h" />, <ScreenCards key="c" />, <ScreenNext key="n" />, <ScreenFlow key="f" />]} />
        </div>
      </section>

      {/* Franja gigante: dos renglones que se corren para lados opuestos mientras bajás */}
      <section className="lx-mega" data-sfx="" aria-hidden="true">
        <div className="lx-mega-row r1">{Array.from({ length: 3 }, (_, k) => <span key={k}>Tu plata, clara <em>✦</em> Sin planillas <em>✦</em> Sin sorpresas <em>✦</em> </span>)}</div>
        <div className="lx-mega-row r2">{Array.from({ length: 3 }, (_, k) => <span key={k}>Cuotas <em>✦</em> Tarjetas <em>✦</em> Vencimientos <em>✦</em> Ahorro <em>✦</em> Dólares <em>✦</em> </span>)}</div>
      </section>

      {/* Un mes con Somos Guafra: se cuenta mientras bajás */}
      <section className="lx-month-sec lx-fx" id="como" data-sfx="">
        <Aurora />
        <div className="ws-w ws-sec">
          <Reveal className="ws-head"><p className="ws-eyebrow">Un mes con {N}</p><h2 className="ws-h2">Del cobro al próximo cobro, sin sorpresas.</h2><p className="ws-lead">Bajá y mirá cómo te acompaña durante un mes. Datos de ejemplo.</p></Reveal>
          <MonthStory />
        </div>
      </section>

      {/* Demo */}
      <section className="lx-demo-sec lx-fx" id="demo" data-sfx="">
        <Aurora grid />
        <div className="ws-w ws-sec lx-two">
          <Reveal className="lx-two-copy"><p className="ws-eyebrow">Probalo ahora</p><h2 className="ws-h2">¿Cuánto te queda? ¿Te alcanza en cuotas?</h2><p className="ws-lead">Mové los valores y mirá la respuesta al instante. Sin registrarte. En {N} estas cuentas se hacen solas con tus datos reales.</p></Reveal>
          <DemoTabs titles={["¿Cuánto te queda?", "¿Te alcanza en cuotas?"]}>{[<QuedaDemo key="q" />, <CuotasDemo key="c" />]}</DemoTabs>
        </div>
      </section>

      {/* Planilla vs Somos Guafra */}
      <section className="ws-soft">
        <div className="ws-w ws-sec lx-two">
          <Reveal className="lx-two-copy"><p className="ws-eyebrow">Por qué {N}</p><h2 className="ws-h2">Planificá sin armar una planilla desde cero.</h2><p className="ws-lead">Cargás tus pagos fijos y tus cuotas una sola vez. Después ves en una pantalla cómo vienen los próximos meses, antes de decidir una compra.</p></Reveal>
          <Reveal className="lx-vs">
            <table>
              <thead><tr><th scope="col"><span className="sr-only">Qué</span></th><th scope="col">Planilla</th><th scope="col">App del banco</th><th scope="col" className="lx-vs-g"><span className="lx-vs-brand"><LogoMark className="lx-vs-mark" /><span>{N.toLowerCase().replace(/\s/g, "")}</span></span></th></tr></thead>
              <tbody>{VS.map(([t, x, b, g], i) => <tr key={t} style={{ "--r": i } as React.CSSProperties}><th scope="row">{t}</th><td>{x === "No" ? <span className="lx-no">✕<span className="sr-only">No</span></span> : x}</td><td>{b === "No" ? <span className="lx-no">✕<span className="sr-only">No</span></span> : b}</td><td className="lx-vs-g"><span className="lx-yes"><svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d="M5 12l5 5L20 7" /></svg>{g}</span></td></tr>)}</tbody>
            </table>
            <p className="lx-vs-note">Cada banco y cada planilla es distinta. {N} calcula con los datos que vos cargás: no se conecta a tu banco.</p>
          </Reveal>
        </div>
      </section>

      {/* Quién está detrás. Las opiniones aparecen solo cuando hay reales cargadas en lib/testimonials. */}
      <section className="ws-w ws-sec" id="historia">
        {TESTIMONIALS.length > 0 && <>
          <Reveal className="ws-head"><p className="ws-eyebrow">Opiniones</p><h2 className="ws-h2">Lo que cuentan quienes ya la usan.</h2></Reveal>
          <div className="ws-grid c3 lx-quotes">{TESTIMONIALS.map((o) => <figure key={o.name + o.quote} className="ws-card"><blockquote>“{o.quote}”</blockquote><figcaption><b>{o.name}</b><span>{o.detail}</span></figcaption></figure>)}</div>
        </>}
        <Reveal className="ws-split">
          <div className="lx-two-copy"><p className="ws-eyebrow">Quién está detrás</p><h2 className="ws-h2">Nació en casa, para ordenar la plata de una familia real.</h2></div>
          <div className="lx-two-copy">
            <p className="ws-lead">Sueldos que llegan en distintos días, cuotas que se juntan y servicios que vencen todos a la vez. Hicimos {N} para responder una sola pregunta: ¿cuánto puedo gastar hoy sin quedar en rojo?</p>
            <Link className="lx-link" href="/quienes-somos">Conocé nuestra historia →</Link>
            <Link className="lx-link" href="/contacto?area=soporte">¿Ya la usás? Contanos cómo te va →</Link>
          </div>
        </Reveal>
      </section>

      {/* Seguridad */}
      <section className="ws-w ws-sec" id="seguridad">
        <div className="lx-sec-head">
          <Reveal className="ws-head" ><p className="ws-eyebrow">Seguridad</p><h2 className="ws-h2">Tus datos, cuidados como corresponde.</h2></Reveal>
          <Link className="lx-link" href="/seguridad">Cómo protegemos tu información →</Link>
        </div>
        <div className="ws-grid c4">{SAFE.map(([ic, t, d], i) => <Reveal key={t} className="ws-card" tilt style={{ "--i": i } as React.CSSProperties}><span className="ws-ic">{ic}</span><h3>{t}</h3><p>{d}</p></Reveal>)}</div>
      </section>

      {/* Precios */}
      <section className="ws-soft lx-fx" id="planes" data-sfx="">
        <Aurora />
        <div className="ws-w ws-sec lx-pricing">
          <Reveal className="ws-head c"><p className="ws-eyebrow">Precios</p><h2 className="ws-h2">Empezá gratis. Pasate a Pro cuando lo necesites.</h2></Reveal>
          <PlanAware><PriceSwitch saving={pm.amount > 0 ? Math.max(0, Math.round((1 - py.amount / (pm.amount * 12)) * 100)) : 0} monthly={plans(pm.text, "mes", "mensual")} yearly={plans(py.text, "año", "anual")} /></PlanAware>
          <p className="ws-fine" style={{ textAlign: "center" }}>Cancelás cuando quieras y tenés 10 días para arrepentirte con <Link href="/reembolsos">devolución total</Link>.</p>
        </div>
      </section>

      {/* Preguntas */}
      <section className="ws-w ws-sec lx-faq2" id="preguntas">
        <Reveal className="lx-faq-side">
          <p className="ws-eyebrow">Preguntas frecuentes</p>
          <h2 className="ws-h2">Lo que más nos preguntan.</h2>
          <p className="ws-lead">Si no encontrás lo que buscás, escribinos y te respondemos.</p>
          <Link className="ws-btn" href="/contacto">Hacer una pregunta</Link>
        </Reveal>
        <FaqList items={FAQ} />
      </section>

      {/* Cierre */}
      <section className="ws-w lx-final-wrap" data-sfx="">
        <Reveal className="lx-final">
          <div><h2 className="ws-h2">Ordená tu plata hoy. Es gratis.</h2><p>Cinco minutos para empezar. Sin tarjeta.</p></div>
          <AppCta className="ws-btn lx-big lx-shine" label="Crear mi cuenta" />
        </Reveal>
      </section>
    </PublicShell>
  );
}
