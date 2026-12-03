# Auditoría integral de Somos Guafra

24/11/2026 · Código `f018d3d7ce945f19dc384eb1b670605661f28750`. Informe y propuestas: **sin cambios en la aplicación, datos reales o producción**.

## Dictamen

La base es sólida para seguir trabajando: Next.js/React/TypeScript, PostgreSQL con Prisma, motor financiero con Decimal, permisos de servidor, prueba gratuita sin tarjeta, Mercado Pago y conciliación. No recomiendo reconstruirlo ni pasar a microservicios.

Antes de ampliar adquisición paga conviene resolver **presupuestos al cambiar moneda, precisión de BTC, validación de recurrencias y concurrencia de cupones**. No se confirmó un incidente P0, cobro duplicado real ni filtración de saldos de terceros.

| ID | Hallazgo reproducido | Consecuencia |
|---|---|---|
| F01 · P1 | Presupuesto ARS 500.000; cambiar moneda principal a USD muestra US$ 500.000 y gasto cero | Información financiera equivocada; el presupuesto sigue siendo ARS en DB |
| F02 · P1 | Cuenta con BTC 0,001 guarda saldo inicial 0 | Pérdida silenciosa de precisión en registros; Guafra no custodia cripto real |
| F03 · P2 | Crear recurrencia acepta accountId de otro espacio y moneda incompatible | Referencia inconsistente; no se crearon movimientos ajenos ni se demostró lectura de saldos |
| F04 · P1 | Agotar cupón entre checkout y autorización deja contrato remoto simulado autorizado y local pendiente | Puede bloquear conciliación de una contratación válida y requiere revisión del equipo |

Soluciones, estimaciones y validaciones: [registro de hallazgos](BUGS_AND_ISSUES.md).

## Evidencia obtenida

- Suite local: **593 casos, 591 aprobados, 2 omitidos, 0 fallidos; 86 archivos aprobados y 1 omitido**. Los dos omitidos requieren PostgreSQL con múltiples conexiones; no confundirlos con pruebas ejecutadas en PGlite.
- TypeScript: salida 0. Build optimizado local con base ficticia: completado y servidor Next listo. No se ejecutó `vercel-build` ni migración productiva.
- Las **28 URLs del sitemap** respondieron HTTP 200, con un H1 y canonical esperado. `www` redirigió al dominio principal. URL inexistente: 404/noindex. `/app` y `/admin` anónimos redirigieron a sus accesos. `/api/health` respondió 200 en esta consulta puntual.
- Inicio y 15 módulos principales recorridos localmente en escritorio/móvil; 9 rutas complementarias en móvil; las 9 opciones del selector de Configuración navegaron correctamente.
- Editor de presupuesto, desplegables seleccionados, búsqueda de movimiento con resultado y totales, salida/ingreso, bloqueo de escenarios en Gratis, activación de trial y chatbot/derivación/reapertura.
- Reproducciones aisladas de F01–F04, con datos ficticios y llamadas de pago interceptadas.

## Límites y pendientes de validación

No es una certificación ni una prueba de todas las combinaciones de botones. Admin se examinó por código y pruebas; no se inició OAuth administrativo real ni se accedió a finanzas de clientes. No hubo pago sandbox/real, renovación acelerada del proveedor, envío de correo real, revisión nueva de paneles cloud ni restauración nueva de backup. La evidencia automatizada de pagos utiliza mocks.

PageSpeed Insights respondió HTTP 429 en móvil y escritorio. No hay CWV de campo, Lighthouse nuevo, Search Console consultada, pruebas de carga ni métricas comerciales observadas. La información que falta está marcada como no evaluada; no se rellenó con supuestos.

## Calificaciones de 1 a 10

Criterio orientativo: hasta 4 puntos por cobertura/claridad, 3 por corrección/consistencia y 3 por evidencia de validación. Son juicios de auditoría, no porcentajes estadísticos de seguridad. Confianza media para código y pruebas locales; evidencia insuficiente para negocio y escala.

| Área | Nota | Evidencia / límite |
|---|---:|---|
| Producto | 7 | Inventario amplio y coherente; F01–F04 y activación por mejorar |
| UX | 7 | Guías y agrupación útiles; densidad y decisiones iniciales mejorables |
| UI | 7 | Branding consistente; deuda CSS y objetivos táctiles por revisar |
| Landing | 7 | Beneficio claro y demo; acceso móvil y promesas comparativas mejorables |
| SEO técnico | 8 | Sitemap/canonical/noindex comprobados; no demuestra posicionamiento |
| Seguridad de aplicación | 7 | Defensas relevantes; F03, advisory y revisión independiente pendientes |
| Arquitectura | 7 | Monolito modular adecuado; mantenimiento en lecturas y consultas sin límite |
| Calidad de código | 7 | Tipado/pruebas; validaciones heterogéneas y servicios extensos |
| Pagos / suscripciones | 7 | Controles fuertes; F04 y falta de E2E del proveedor |
| Trial | 8 | Una vez por espacio, 14 días sin tarjeta; abuso multicuenta sigue posible |
| Cancelaciones | 7 | Intención durable y cobertura conservada; falta validación externa |
| Rendimiento real | No evaluado | Sin CWV, RUM ni Lighthouse disponible |
| Escalabilidad real | No evaluado | Sin carga ni límites cloud comprobados |
| Confiabilidad operativa | 6 | Health/jobs/alertas en código; restore y ejecución cloud no verificados aquí |
| Monetización | 6 | Modelo claro; no hay evidencia de conversión y F04 afecta confianza |
| Marketing / potencial comercial | No evaluado | Sin adquisición, retención o margen observados |
| Preparación técnica para producción | 6 | Publicado, pero requiere cerrar riesgos y demostrar recuperación |

## Decisión recomendada

1. Autorizar F01–F04 con pruebas en rama separada.
2. Aislar previews, verificar backup/restore y scheduler (F06/F07/F12).
3. Resolver dependencia vulnerable de forma compatible, medir rendimiento y ajustar UX sin quitar funciones.
4. Medir activación/retención antes de ampliar funciones o invertir en anuncios.

**Nada de esta implementación está aprobado por este informe.** Se espera la decisión del dueño.

## Los doce entregables

- [Funcional, pagos y estados](AUDIT_FUNCTIONAL.md)
- [UX/UI](AUDIT_UX_UI.md)
- [SEO](AUDIT_SEO.md)
- [Seguridad](AUDIT_SECURITY.md)
- [Arquitectura e inventarios](AUDIT_TECHNICAL.md)
- [Rendimiento](AUDIT_PERFORMANCE.md)
- [Negocio y costos](BUSINESS_STRATEGY.md)
- [Crecimiento y correos](GROWTH_STRATEGY.md)
- [Roadmap y despliegue](TRANSFORMATION_ROADMAP.md)
- [Hallazgos](BUGS_AND_ISSUES.md)
- [Métricas](METRICS_AND_KPIS.md)
