# SEO técnico, semántico y estrategia

24/11/2026 · `f018d3d` · Consultas anónimas, sin cambios de Search Console.

## Verificaciones

El sitemap contiene28URLs. Se solicitaron todas: **28HTTP200, un H1 por respuesta y canonical coherente**. Incluye landing, herramientas, guías, glosario, productores, empresa/contacto/seguridad y legales. No se inferió indexación de estos códigos200: Google decide indexar y no se consultó la propiedad Search Console.

`robots.ts` permite público, excluye app/admin/api y publica sitemap. `app/layout.tsx` marca noindex/nofollow; accesos privados consultados anónimamente redirigen a ingreso, sin datos financieros. URL inexistente devolvió404/noindex. `www` terminó en dominio principal con TLS válido desde la máquina. Footer Defensa del Consumidor devolvió403 a cliente automatizado: no se probó que el enlace esté roto para personas; verificar manualmente antes de cambiarlo.

Fuente de resultados: `.data/audit-sitemap-http.json` y `.data/audit-public-http.json`. SEO por código: `lib/seo.ts`, `app/sitemap.ts`, `robots.ts`, `layout.tsx`, metadatos de páginas y `content/guides.ts`. Organization/OG/Twitter existen en fuentes; no se ejecutó Rich Results Test ni validación de todas sus variantes. Canonical de login admin hereda raíz, pero es noindex: baja prioridad, no un problema de duplicación pública masiva.

## Valor y oportunidades

Hero comunica disponible y proyección, no sólo registro histórico. Herramientas gratuitas y guías aportan páginas con intención concreta. La jerarquía y SSR permiten contenido sin esperar cliente. No se detectó el supuesto de que todas las páginas legales canonicalicen al home: respondieron con su URL propia.

Oportunidad principal: demostrar experiencia y resolver búsquedas específicas, no repetir «finanzas personales» en cada título. Guías actuales deben incorporar ejemplos originales, autor/revisor real, fecha de revisión cuando cambie el contenido y vínculo a herramienta/función. No inventar autoridad, estrellas ni cifras de ahorro.

| Cluster / intención | Activo actual / propuesta | Conversión adecuada |
|---|---|---|
| Cómo organizar sueldo / llegar fin de mes | Guía existente y demo disponible | Crear cuenta con ejemplo de próximos cobros |
| Presupuesto personal / 50-30-20 | Herramienta y guía; explicar límite vs gasto vs pendiente | Probar presupuesto, sin exigir pago |
| Cuotas o contado / costo del préstamo | Calculadoras existentes, ejemplos de supuestos | Registrar compromiso o simular; no consejo financiero individual |
| Calendario pagos / gastos que se repiten | Guía de recurrentes y casos alquiler/servicios | Crear primera regla |
| Ingresos variables / productores | Página productores, estimaciones vs liquidaciones | Demo Agro con datos ficticios |
| Alternativa planilla / control pesos y dólares | Comparación honesta con límites y carga manual | Importar CSV y revisar |
| Fondo emergencia / objetivos ahorro | Herramienta + guía de aportes | Crear objetivo Gratis |

No hay volúmenes de palabras clave, posiciones, backlinks, impresiones ni CTR medidos. Estos clusters son hipótesis basadas en producto/intención; no pronóstico de tráfico.

## Plan3–6meses

Mes1: inventario Search Console por indexación/consultas, baseline orgánico, revisión de metadatos/JSON-LD y enlaces. Priorizar4guías que conecten con primer valor real; corregir F01 antes de promover presupuesto.

Mes2–3: publicar2contenidos originales por semana como capacidad propuesta, revisar consultas reales y mejorar los que ya reciben impresiones. Herramienta→guía→registro→activación con enlaces contextuales. Mostrar autor real y metodología en temas de dinero.

Mes4–6: profundizar los clusters que producen activaciones retenidas, alianzas educativas y casos reales con consentimiento. Revisar contenido monetario/tasas regularmente; no crear cientos de páginas por ciudad/moneda sin utilidad.

Medir: páginas indexables/indexadas, impresiones/CTR por intención, registros orgánicos, activación7d y retención30d. Tráfico sin uso no demuestra crecimiento sostenible.

## Accesibilidad y rendimiento

H1 correcto no significa jerarquía semántica completa; menús usan h6 y requieren revisión de lector de pantalla. Hay skip link y etiquetas en controles inspeccionados. F15 pide verificación táctil y teclado; no se ejecutó auditoría WCAG completa.

CWV no evaluados: PageSpeed429 y sin CrUX/RUM. Objetivos y medición en [rendimiento](AUDIT_PERFORMANCE.md). No prometer una mejora SEO por cambiar colores o por un build exitoso. Hreflang sólo si se crean versiones lingüísticas reales; la lista de monedas no justifica idiomas inexistentes.
