# Métricas SaaS verificables

24/11/2026 · `f018d3d` · Fórmulas/propuestas, sin cifras comerciales inventadas.

## Lo que existe

`admin-metrics.ts` calcula usuarios, actividad lastSeen, trials/regalos/pagos, MRR de acuerdos, churn por cobertura, funnel y retención. `product-activity.ts` registra día activo sin saldos/movimientos, unicidad por usuario/día. Retención utiliza esos días desde analyticsStartedAt; no reconstruye mágicamente actividad anterior. `business-state.ts` distingue cobertura pagada de intento. `payment-finance.ts` registra bruto/reembolso/contracargo/recuperación; `company-finance.ts` usa neto y acreditación recibidos del proveedor.

Se excluyen cuentas de prueba mediante excludeFromMetrics en informes comerciales relevantes; no modificar su acceso ni ledger. Admin Cobros muestra también todos los registros operativos: comprobar etiquetas/exclusiones antes de comparar totales de pantallas con universos diferentes. No volver a contar abandono de checkout como cancelación pagada.

No se consultaron métricas reales actuales de usuarios/pagos, ni analytics/Search Console. Todas las tasas actuales: **no evaluadas**.

## Diccionario propuesto

| Indicador | Fórmula / definición | Fuente y controles |
|---|---|---|
| Registro | Cuenta titular creada y no prueba | User+membership; dedupe por usuario |
| Activación7d | Nuevos titulares que completan tarea de valor en7d / elegibles7d | Elegir evento «cuenta + movimiento + compromiso/omisión explícita»; omitir paso no inventa ingreso |
| DAU/WAU/MAU | Usuarios únicos con evento válido en1/7/30d | ProductActivity; distinguir de lastSeen técnico |
| RetenciónD7/D30 | Cohorte que vuelve en día7/30 / cohorte suficientemente antigua | Día Argentina consistente; mostrar tamaño, fecha inicio, sin cohortes inmaduras |
| Conversión pago | Titulares con primer pago aprobado / cohorte elegible | Invoice aprobado, excluye regalos/trial/pending |
| Conversión trial | Trials iniciados que pasan a primer pago / trials con ventana completa | Separar compra programada de pago cobrado |
| MRR comprometido | Suma importe contractual mensual; anual/12 | Acuerdos autorizados vigentes y vinculados; cupón/precio contrato, no precio nuevo de landing |
| MRR pagado/activo | MRR de clientes con cobertura pagada y renovación vigente | Separado de autorizado con primer cobro futuro |
| ARR |12×MRR definido | No es caja cobrada ni previsión garantizada |
| Caja bruta | Pagos aprobados por fecha de aprobación | PaymentEvent gross, moneda y reversiones aparte |
| Neto PSP | Neto informado por proveedor | Invoice.netAmount; sin inventar por tasa universal |
| Disponible/acreditar | Neto released vs pendiente de liberación | Fecha/status de proveedor;18d es referencia, no prueba de disponibilidad |
| Churn clientes | Pagadores del inicio sin cobertura al final / pagadores inicio | Mostrar «No aplica» si denominador0; renovación apagada con cobertura aún vigente aparte |
| Revenue churn/NRR | MRR perdido/expansión de cohorte inicial, sin nuevos | No mezclar annual cash ni devaluación; versión de definición |
| ARPU | MRR / clientes pagos del mismo universo | Excluir trial/regalo; mostrar unknown si faltan importes |
| LTV | Estimación por cohortes/margen; aproximación ARPU×margen/churn sólo con estabilidad | No usar con pocos clientes o churn0 como infinito |
| CAC | Gasto adquisición atribuible / nuevos clientes pagos | Ventana y canal; incluye creatividades/comisiones atribuibles |
| Pago fallido | Intentos de cobro rechazados / intentos de cobro | Checkout abandonado no es rechazo; dedupe por providerRef |
| Recuperación | Pagos fallidos que luego se aprueban / fallidos elegibles | Ventana explícita, sin contar duplicados |
| Abandono checkout | Intenciones válidas sin autorización/pago tras ventana / intenciones | Separar23h/24h/7d y pending en curso; no churn |
| Soporte | Primera respuesta humana, resolución, reapertura y backlog | Días/horas hábiles, no respuesta automática como cumplimiento SLA |
| Costo cliente pago | Costos variables atribuibles / clientes pagos | Hosting/email/PSP/soporte; costos fijos separados |

## Dashboard recomendado

Resumen: cobros reales, cobertura, renovación, pendientes y alertas. Conversión: visitantes→registros→activados→trial→primer pago con ventanas comparables. Retención: cohortes y muestras. Finanzas: bruto, devoluciones, comisión, neto conocido/estimado, liberado, por acreditar, costos pagados/proyectados. Soporte: equipo/esperando cliente/revisión/resuelto, prioridad y tiempos. Sistema: atrasos de webhook/conciliación/outbox y errores.

Cada tarjeta debe mostrar período, zona horaria, definición y origen del dato; exportación con misma consulta. No redondear muestras pequeñas a una certeza comercial. `financeReport` y overview deben evolucionar hacia agregación SQL cuando la carga lo justifique F09.

## Eventos mínimos de producto propuestos

Registro, correo confirmado, onboarding terminado/omitido, primera cuenta, primer movimiento, primer compromiso, presupuesto guardado, trial iniciado/terminado, checkout solicitado/reutilizado, autorización, pago aprobado/rechazado, renovación apagada, pérdida de cobertura, soporte escalado/resuelto. Sólo IDs pseudónimos, tipo y tiempo; nunca descripción, saldo, monto personal o texto del chat en analítica de marketing.

Atribución de visitas públicas Vercel Analytics existe; no equivale a atribución de ingresos completa. Cambiar tracking requiere evaluar privacidad/consentimiento y aprobación. Toda nueva métrica debe tener test de fixtures: trial no suma MRR pago, pending no suma churn, anual divide por12, reembolso no duplica bruto, cuenta interna excluida consistentemente.
