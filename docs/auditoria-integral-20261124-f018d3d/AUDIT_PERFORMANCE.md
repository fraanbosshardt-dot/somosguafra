# Rendimiento y capacidad

24/11/2026 · `f018d3d` · Mediciones puntuales, sin optimización aplicada.

## Evidencia medida

- Landing pública: HTML127.348 bytes decodificados; 11 scripts iniciales únicos, **643.245 bytes sin comprimir** y **200.684 bytes gzip calculado localmente**. No confundir gzip local con transferencia exacta de CDN/Brotli ni sumar fuentes/CSS como si estuvieran incluidos.
- Consultas HTTP anónimas desde esta máquina: root813ms, herramientas937ms, guías938ms, glosario562ms, novedades501ms, productores516ms; health1477ms. Tiempo hasta leer respuesta completa, **no TTFB puro**, sin mediana ni p95. Las cifras cambian con red/caché/cold start.
- Fuente: `.data/audit-public-http.json`, `.data/audit-js.json`; no se guardaron cookies autenticadas ni datos financieros reales.
- PageSpeed Insights API móvil y escritorio: HTTP429, sin resultado Lighthouse. No hay valores nuevos de LCP/INP/CLS, CPU, memoria, CrUX, RUM o latencia interna de DB.
- Build optimizado local con datos ficticios completó; no representa hardware móvil ni rendimiento cloud. Screenshots de skeleton iniciales se repitieron esperando h1 visible; no se usaron como prueba de fallo de carga.

## Hallazgos de código y prioridades

| ID | Evidencia | Hipótesis a medir | Intervención propuesta |
|---|---|---|---|
| F08 | `app/app/layout.tsx` ejecuta materialize/closeStatements al caducar; `materialize` recorre reglas | Primer acceso tras intervalo espera trabajo derivado | Jobs por lotes, fallback idempotente y presupuesto temporal; consistencia primero |
| F09 | admin-metrics overview/funnel/retention, company-finance y export io cargan conjuntos completos | Coste crece con historial/usuarios | Agregación SQL, paginación/cursor, streaming y rollups medidos |
| F10 | db.ts pool5 por instancia, funciones sfo1 | Concurrencia y distancia a DB dominan latencia | Verificar región/límites reales y pooler; no mover infraestructura a ciegas |
| F19 | Root Roboto/Fredoka y público Inter/InterTight; CSS global y animaciones | Familias/pesos/efectos no usados cuestan carga/render | Auditar cascada y uso real antes de quitar; respetar identidad |

Ya existe: chat cargado bajo demanda (`chat-widget.tsx`); assets Next cacheables; páginas privadas no-store; consultas específicas para búsqueda de movimientos; mantenimiento con marca temporal; listas y pagos con paginación en áreas relevantes. No reimplementar lo que ya está ni introducir caché compartida de información privada.

## Método para medir antes/después

Separar público y autenticado. Para público ejecutar3–5 corridas por móvil/escritorio en misma versión, red y localización. Para autenticado utilizar fixture fija con1k/10k movimientos y100/1k recurrencias, sin datos reales. Medir navegación fría/caliente, acción de gasto, filtro, presupuesto y retorno de pago simulado.

Indicadores: p50/p95 de request y SQL, número de consultas, conexiones activas, memoria de export, bytes JS/CSS/fuentes y errores. TTFB medido con herramienta que separe DNS/TLS/primer byte; no reciclar tiempo total de urllib.

Objetivos propuestos, no resultados actuales: LCP≤2,5s, INP≤200ms, CLS≤0,1 al percentil75; p95 de páginas comunes<1,5s bajo carga acordada; acciones sin proveedor<1s; cero errores de pool. Los umbrales CWV provienen de [Web Vitals](https://web.dev/articles/vitals); los presupuestos de API son objetivos propios pendientes de baseline.

## Escenarios de escala: estimación, no prueba

Supuesto explícito:20%DAU,10 aperturas por DAU/día, pico10 veces promedio y5 conexiones máximas por instancia. 100/1.000/10.000/100.000 cuentas implicarían200/2.000/20.000/200.000 aperturas diarias bajo esos supuestos. Usuarios registrados no equivalen a concurrentes.

| Cuentas | Riesgo predominante | Paso antes de escalar |
|---:|---|---|
|100|Operación y errores de integridad|F01–F04, alertas y restore|
|1.000|Pools/latencia y soporte|Carga aislada y SQL medido|
|10.000|Export, resúmenes y jobs|Agregaciones, lotes y capacidad DB|
|100.000|Retención de datos, observabilidad y concurrencia|Prueba de capacidad representativa y costos reales; no prometer que configuración actual alcanza|

No estimar capacidad exacta sin plan contratado, tamaño/índices, tasa de actividad y distribución de carga. No hacer pruebas de estrés contra producción.
