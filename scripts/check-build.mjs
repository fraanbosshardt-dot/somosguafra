// Safe HTTP smoke test for the built local server; no browser, payment writes or real credentials.
import { spawn } from "node:child_process";
const base = "http://127.0.0.1:3107";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3107"], {
  env: { ...process.env, MP_ACCESS_TOKEN: "", MP_WEBHOOK_SECRET: "", RESEND_API_KEY: "", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" }, stdio: "ignore",
});
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("El servidor de prueba terminó antes de iniciar.");
    try { if ((await fetch(base + "/api/health", { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
  if (!ready) throw Error("El servidor local no quedó listo.");
  for (const path of ["/", "/registro", "/contacto", "/terminos", "/sitemap.xml", "/robots.txt"]) {
    const r = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    if (r.status !== 200) throw Error(`Smoke test falló en ${path}: ${r.status}`);
    await r.arrayBuffer();
  }
  // Verifica la separación real de estilos en Next compilado, no sólo imports de código fuente.
  for (const [path, needsAuthCss] of [["/", false], ["/contacto", false], ["/ingresar", true], ["/registro", true], ["/recuperar", true]]) {
    const response = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    if (response.status !== 200) throw Error(`No se pudo verificar CSS en ${path}`);
    const html = await response.text();
    const stylesheets = [...html.matchAll(/<link\b[^>]*>/g)].map(match => match[0]).filter(tag => /\brel="stylesheet"/.test(tag)).map(tag => tag.match(/\bhref="([^"]+)"/)?.[1]).filter(Boolean);
    let hasAuthCss = false;
    for (const href of stylesheets) {
      const url = new URL(href, base);
      if (url.origin !== base) throw Error("El smoke no descarga estilos de otros orígenes.");
      const cssResponse = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!cssResponse.ok) throw Error(`Falta una hoja de estilos en ${path}`);
      hasAuthCss ||= /\.nx\s*\{/.test(await cssResponse.text());
    }
    if (hasAuthCss !== needsAuthCss) throw Error(`Estilos de acceso incorrectos en ${path}`);
  }
  for (const path of ["/app", "/admin"]) {
    const r = await fetch(base + path, { redirect: "manual" });
    if (![303, 307, 308].includes(r.status)) throw Error(`Acceso anónimo no bloqueado en ${path}`);
    if (!r.headers.get("cache-control")?.includes("no-store")) throw Error(`Falta no-store en ${path}`);
  }
  for (const path of ["/api/cron/cobros", "/api/health/operaciones"]) {
    if ((await fetch(base + path)).status !== 401) throw Error(`Falta autorización en ${path}`);
  }
  console.log("Smoke HTTP local: páginas públicas, redirects privados y autorización operacional correctos.");
} finally { server.kill(); }
