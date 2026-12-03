# Auditoría funcional, cobros y estados

24/11/2026 · `f018d3d` · Sin implementación. IDs y soluciones en [hallazgos](BUGS_AND_ISSUES.md).

## Motor financiero

`ledger.ts` distingue cuentas, movimientos y obligaciones. Una obligación no mueve dinero; pagarla genera transacción y vínculo. Los pagos parciales descuentan el resto. Transferencias tienen dos piernas y no son ingresos/gastos; reversiones conservan trazabilidad. `cards.ts` separa compra/gasto del pago del resumen. `debts.ts` genera cronogramas. `forecast.ts` combina caja, compromisos, recurrencias, tarjetas y estimaciones sin convertir estimaciones en movimientos.

Decimal y half-even evitan errores normales de centavos; F02 muestra que dos decimales no bastan para todas las monedas ofrecidas. Materialización tiene claves únicas por regla/ocurrencia. Dos conceptos parecidos cargados manualmente no son necesariamente duplicados: nunca borrarlos sólo por nombre.

## Inventario de funciones y mejora por área

UI significa pantalla abierta localmente; pruebas del módulo no garantizan todas sus combinaciones.

| Área | Funcionamiento / evidencia | Mejora propuesta |
|---|---|---|
| Inicio | Disponible y compromisos, guía inicial; UI desktop, spendable/forecast/ledger y tests | Número principal con horizonte y explicación próxima; omitir ingreso fijo sin inventar importes |
| Movimientos | Hechos, búsqueda, filtros, edición/reversión; UI desktop/móvil. Buscar Compra demo 250 devolvió $10 y totales $10 | Mantener agrupación de filtros; secundarias compactas, no volver al diseño disperso anterior |
| Cuentas | Saldos calculados, conciliación y cuotas; UI y ledger tests | Corregir precisión F02; saldo inicial no es ingreso |
| Revisión | Cuentas, pendientes y categorías; UI y financial-summaries | Priorizar problemas reales y conservar contexto al volver |
| Próximos/calendario | Compromisos y parciales, vencimientos, orden/filtros; UI y ledger/recurring tests | Duplicados sugeridos revisables; selección múltiple con impacto claro |
| Recurrentes | Reglas, aumentos, pausa y versiones futuras; UI desplegada y tests | F03; distinguir editar/terminar/borrar; categorías según ingreso/gasto |
| Tarjetas | Cuotas, ciclos, vencimientos, PDF, pago de resumen; UI vacía y cards/statement-pdf tests | Moneda/ciclo siempre visibles; confirmar PDF antes de importar; ampliar UI con tarjeta poblada |
| Deudas | Cronogramas y pagos parciales; UI con dos préstamos ficticios y debts tests | Explicar capital vs total de cuotas y CFT orientativo |
| Presupuestos | Límites, gasto, previsto, margen y traslado; UI editor, planning/budget-projection/budget-carry tests | F01; margen no es saldo ni dinero apartado |
| Objetivos | Aportes, simulación mensual, edición; UI y planning tests | Aclarar que registrar ahorro no transfiere ni bloquea fondos |
| Flujo | 12 meses Gratis, 24/36/60 Pro y detalle diario; UI desplegada y forecast tests | Leyenda real/previsto/estimado; detalle progresivo |
| Simulador | Cuotas Gratis y escenarios Pro; UI y bloqueo Gratis comprobado | Conservar aviso «No cambia tus datos» |
| Agro | Ventas reales/estimadas y reemplazo al liquidar; UI vacía y grain tests | Activación según uso; no asumir sueldo fijo |
| Inversiones/patrimonio | Posiciones, valuaciones, bienes y cotizaciones; UI y wealth/quotes tests | Fuente, fecha, moneda y valores faltantes visibles |
| Resumen/informes | Mes/categoría/comparación/export; UI y financial-summaries/io tests | Definiciones consistentes y navegación al detalle |
| Categorías/favoritos/reglas | Clasificación y carga rápida; UI y categories/experience tests | Desambiguar nombres, sugerencia vs modificación confirmada |
| Importar/exportar | CSV Gratis; Excel/OFX/PDF según Pro; UI y io/import-review tests | Revisión de duplicados, resultado antes/después, export por lotes F09 |
| Alertas | Insights/vencimientos/push; UI y insights/push tests | Mensajes accionables sin alarmismo |
| Configuración | Perfil/seguridad/datos; organización; plan/equipo | Las nueve opciones navegaron correctamente en móvil; conservar marco estable |
| Ayuda/chat | FAQ y respuestas preparadas con derivación | UI: asesor reemplaza conversación; cerrar/reabrir vuelve Inicio. No registrar ese defecto anterior como vigente |

### Presupuesto con ejemplo verificado

Límite $500.000, gasto $152.510, previsto $50.000: margen $297.490. «Contar el margen en mi flujo» agrega esa estimación al fin del mes; no crea transacción ni obligación. El gasto nuevo consume margen y debe evitar doble conteo. Copiar copia límites/opciones, no gastos. Traslado requiere revisión explícita. El caso de misma moneda fue coherente; F01 aparece al cambiar moneda principal.

## Contratación, renovación y baja actuales

1. Landing POST deliberado crea intención firmada con ciclo/precio y vencimiento (`purchase-intent.ts`, `actions/purchase.ts`). GET no crea acuerdos.
2. Sin sesión: registro/ingreso, segundo factor y correo confirmado cuando corresponde. Se conserva intención y se revalida precio servidor.
3. `landingPurchase` consulta membresía, suscripción, acuerdo e invoice. Pago/contrato pendiente lleva a Mi plan; cobertura paga/concesión lleva a app. Un historial vencido/cancelado no impide volver a contratar.
4. Gratis/trial elegible: `startCheckout` valida precios, lock de workspace y reservas; POST MP con clave de idempotencia, referencia ligada a workspace/cupón/intento y mes/año.
5. Se reutiliza checkout compatible. Reemplazar condiciones requiere confirmar solicitud y estado remoto; no crear otra a ciegas.
6. Webhook HMAC/timestamp + API oficial. `applyPreapproval` registra contrato, `applyPayment` verifica pago/importe/moneda/fechas. Autorizar contrato no equivale a pago aprobado.
7. `/pagos/volver` selecciona sólo espacio propio y concilia. URL approved=1 no acredita pago. Navegador cerrado no impide webhook/job.
8. Mercado Pago renueva; pago aprobado cubre período calendario con último día de mes correcto (`paidUntil`). No se suman 30/365 días ciegamente.
9. Rechazo/pendiente no extiende cobertura. Lo ya pagado sigue hasta vencer; después Gratis. No hay gracia adicional inventada.
10. Cancelar persiste intención, solicita baja y sólo confirma cancelled remoto. Conserva período cubierto. Cambiar plan, cancelar renovación, eliminar cuenta y borrar datos son procesos distintos.
11. Reembolso total/contracargo invalida ese período; parcial conserva fin original. Guafra no ejecuta devoluciones por interpretar un email.
12. Conciliación con cursor/budget recupera eventos; outbox con dedupe/lease evita avisos repetidos/obsoletos. **F04 sigue siendo un defecto real de ese recorrido en simulación**.

Contraste: [documentación oficial de webhooks MP](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/additional-content/your-integrations/notifications/webhooks). No se verificó la configuración real de la cuenta PSP en esta auditoría.

```mermaid
flowchart LR
 V[Elegir ciclo] --> I[Intención POST firmada]
 I --> A[Autenticación y correo]
 A --> B{Estado backend}
 B -->|Pendiente| M[Mi plan: retomar]
 B -->|Pago vigente| APP[Aplicación]
 B -->|Gratis o trial| C[Reserva única y MP]
 C --> W[Webhook y API oficial]
 W --> P{Pago verificado}
 P -->|Aprobado| R[Invoice y cobertura]
 R --> APP
 P -->|Pendiente o rechazo| M
 W --> J[Conciliación y outbox]
```

## Matriz de estados

| Dimensión | Estados | Reglas |
|---|---|---|
| Acceso derivado | FREE, trial, paid, granted | Trial sólo elegible; paid requiere cobertura; vencimiento no borra datos |
| Subscription DB | ACTIVE, TRIALING, PAST_DUE, CANCELED | ACTIVE de contrato no basta para acceso pago; CANCELED puede conservar período pagado |
| BillingAgreement | creating, uncertain, pending, authorized, paused, cancelled; sustitución según flujo | uncertain bloquea otro intento; pending→authorized requiere API; intención de baja durable; evento viejo no reemplaza contrato actual |
| Invoice | pending, in_process, approved, rejected, refunded, charged_back, cancelled | Pago ajeno/importe distinto no activa; duplicado no cambia fin; reversión recalcula cobertura |
| Seguimiento comercial | pendiente reciente, incompleto >24h, convertido, cerrado, revisar | Incompleto nunca significa churn de cliente pagado |

Trial explícito: 14 días sin tarjeta y una vez por espacio, conserva datos y vuelve Gratis al expirar. Se probó activación local: hasta 8/12/2026. Compra mensual/anual durante trial programa inicio tras cobertura gratuita (tests mock). Abuso multicuenta no queda eliminado. Recomiendo conservar freemium + trial sin tarjeta y medir antes de introducir fricción.

Cancelar renovación conserva acceso pagado; perder Pro no elimina recursos excedentes. Compartidos conservan lectura según reglas. Upgrade mensual→anual tiene proceso para detener acuerdo previo; no prometer prorrateo no implementado.

## Matriz mínima de validación financiera

Las regresiones relevantes pasaron con mocks; nombres exactos anexados al final. No equivalen a E2E sandbox. Cada fila describe estado inicial→acción→resultado esperado; el resultado observado es el nivel de evidencia indicado.

| Caso inicial / acción | Resultado esperado | Observado / evidencia |
|---|---|---|
| Nuevo/Gratis elige Pro | Auth e intención→checkout único | Tests landing-purchase/purchase-intent; PSP E2E pendiente |
| Elegible inicia trial | Pro14d, una vez | UI ficticia y billing tests |
| Trial vence | Gratis y datos conservados | effectivePlan/tests; no se esperaron14d reales |
| Trial compra mes/año | Conservar días, inicio programado | billing tests mock |
| Sólo autoriza contrato | Sin período pago indebido | billing-state-regressions pasó |
| Pago aprobado | Invoice y fin correcto | billing tests mock |
| Rechazado/pendiente/in_process | No extender cobertura | Tres regresiones pasaron |
| Pago/evento duplicado | Mismo invoice y fin | billing/state/mail tests |
| Evento viejo o demorado | No retroceder estado final | Regresiones timestamp/estado; no demora externa real |
| Paga y cierra navegador | Backend otorga cobertura | applyNotification probado con mock; no pago externo |
| Renovación aprobada | Nuevo período calendario | billing tests |
| Renovación rechazada | No extender, conservar lo previo | Planes y billing tests |
| Cancela renovación | Remoto detenido, cobertura previa | cancel tests mock |
| HTTP200 sin cancelled | No fingir baja confirmada | Regresión específica pasó |
| Cancelación incierta | Intención durable y reintento | billing tests; no baja real |
| Reactiva vencida | Contrato seguro, sin duplicar activo | Routing/estado tests; UI pagada pendiente |
| Mensual→anual | Detener previo, ciclo correcto | billing tests mock |
| Downgrade al vencimiento | Datos conservados y límites | Tests de permisos/cuotas |
| Reembolso total | Revocar sólo período afectado | Regresiones pasaron |
| Parcial | Mantener fin original | Regresión pasó |
| Contracargo | Recalcular y reversión financiera | Tests mock; no disputa externa |
| Dos pestañas/pools | Una reserva remota | Local PGlite/mock; prueba PostgreSQL multipool omitida F12 |
| Manipula precio/plan/referencia | Rechazar sin acceso | unexpected amount/reference tests |
| Workspace ajeno en retorno | No seleccionar ni conciliar | billing-return-route tests |
| Proveedor falla/historial incompleto | Error/reintento/cursor durable | Reconciler regressions |
| DB cae durante commit | Rollback y retry seguro | Transacciones inspeccionadas; fault injection integral pendiente |
| Remoto cancelado/local activo | Conciliar conservando lo pagado | Código/tests; no cuenta PSP real |
| Remoto autorizado/local pendiente | Recuperar o conflicto explícito | Tests + F04 reproduce divergencia por cupón |
| Último cupón se consume antes de autorizar | Política consistente y ledger procesable | **F04 falló**, sólo PSP simulado |

## Admin y soporte

Admin tiene Resumen, Clientes, Cobros/cupones, Finanzas, Conversaciones, Consultas del sitio, Comunicaciones, Sistema/seguridad, Actividad, Equipo y Ajustes. Permisos inspeccionados y tests; sin nueva sesión visual de administrador. Listados de cobros/finanzas paginan; agregaciones globales requieren F09.

Bot usa respuestas preparadas, no IA externa. Sesión automática inactiva termina a30min; caso humano conserva historial/código. Equipo toma reserva de edición, utiliza respuesta guardada, asigna responsable y registra nota interna/estado/prioridad. Responder deja esperando al cliente; resolver/cerrar conserva historial y nueva respuesta puede reabrir. No cerrar reclamos sin atención por timeout genérico. Inbound email sigue aplazado; aviso lleva al mismo chat.

F18: propuesta comercial, no aplicada: incompleto a24h y cierre comercial a7d. Expirar contrato remoto pendiente requeriría GET, ausencia de pagos en curso y control de carrera. Nunca cancelar autorizados por antigüedad ni contarlos como churn.

## Evidencia automatizada del run local

Fuente `.data/audit-integral-results.json` y log de npm test. Son pruebas unitarias/integración con fixtures, no E2E PSP.

| Archivo | Aprobadas | Omitidas | Fallidas |
|---|---:|---:|---:|
| `accounts-order.test.ts` | 2 | 0 | 0 |
| `admin-audit-regressions.test.ts` | 7 | 0 | 0 |
| `admin.test.ts` | 9 | 0 | 0 |
| `app-usability-regressions.test.ts` | 11 | 0 | 0 |
| `audit-integrity.test.ts` | 10 | 0 | 0 |
| `audit-migration.test.ts` | 1 | 0 | 0 |
| `audit.test.ts` | 9 | 0 | 0 |
| `auth.test.ts` | 7 | 0 | 0 |
| `backup.test.ts` | 2 | 0 | 0 |
| `billing-failure.test.ts` | 2 | 0 | 0 |
| `billing-mail.test.ts` | 5 | 0 | 0 |
| `billing-provider-probe.test.ts` | 4 | 0 | 0 |
| `billing-retention.test.ts` | 2 | 0 | 0 |
| `billing-return-route.test.ts` | 7 | 0 | 0 |
| `billing-return.test.ts` | 8 | 0 | 0 |
| `billing-state-regressions.test.ts` | 17 | 0 | 0 |
| `billing.test.ts` | 51 | 0 | 0 |
| `budget-projection.test.ts` | 20 | 0 | 0 |
| `business-finance.test.ts` | 7 | 0 | 0 |
| `calc.test.ts` | 5 | 0 | 0 |
| `cards-pro.test.ts` | 12 | 0 | 0 |
| `chat-history.test.ts` | 3 | 0 | 0 |
| `chat-return-route.test.ts` | 4 | 0 | 0 |
| `checkout-followup.test.ts` | 2 | 0 | 0 |
| `communication-preferences.test.ts` | 3 | 0 | 0 |
| `contact.test.ts` | 3 | 0 | 0 |
| `debt-text.test.ts` | 8 | 0 | 0 |
| `debts-edit.test.ts` | 5 | 0 | 0 |
| `debts-extras.test.ts` | 4 | 0 | 0 |
| `debts-reshape.test.ts` | 4 | 0 | 0 |
| `diagnostics.test.ts` | 1 | 0 | 0 |
| `email-template.test.ts` | 11 | 0 | 0 |
| `email-verify.test.ts` | 3 | 0 | 0 |
| `email.test.ts` | 3 | 0 | 0 |
| `extras.test.ts` | 3 | 0 | 0 |
| `google.test.ts` | 9 | 0 | 0 |
| `grain-edit.test.ts` | 7 | 0 | 0 |
| `grain-monthly.test.ts` | 5 | 0 | 0 |
| `guafra-chat-route.test.ts` | 7 | 0 | 0 |
| `guafra-chat.test.ts` | 17 | 0 | 0 |
| `health.test.ts` | 2 | 0 | 0 |
| `holdings.test.ts` | 7 | 0 | 0 |
| `income-categories.test.ts` | 5 | 0 | 0 |
| `landing-purchase.test.ts` | 13 | 0 | 0 |
| `ledger.test.ts` | 13 | 0 | 0 |
| `maintenance.test.ts` | 3 | 0 | 0 |
| `modules.test.ts` | 11 | 0 | 0 |
| `money.test.ts` | 8 | 0 | 0 |
| `movements-edit.test.ts` | 17 | 0 | 0 |
| `operations-auth.test.ts` | 2 | 0 | 0 |
| `password-reset.test.ts` | 2 | 0 | 0 |
| `pdf-quota.test.ts` | 2 | 0 | 0 |
| `plan-subscription-card.test.ts` | 7 | 0 | 0 |
| `planning-review.test.ts` | 5 | 0 | 0 |
| `postgres-concurrency.test.ts` | 0 | 2 | 0 |
| `product-actions.test.ts` | 6 | 0 | 0 |
| `product-experience.test.ts` | 19 | 0 | 0 |
| `proxy.test.ts` | 1 | 0 | 0 |
| `public-plan-route.test.ts` | 6 | 0 | 0 |
| `public-plan.test.ts` | 31 | 0 | 0 |
| `purchase-actions.test.ts` | 6 | 0 | 0 |
| `push.test.ts` | 3 | 0 | 0 |
| `recovery-codes.test.ts` | 1 | 0 | 0 |
| `recurring-edit-safety.test.ts` | 3 | 0 | 0 |
| `referrals.test.ts` | 4 | 0 | 0 |
| `resend-webhook.test.ts` | 4 | 0 | 0 |
| `review-r.test.ts` | 2 | 0 | 0 |
| `rules.test.ts` | 5 | 0 | 0 |
| `search-performance.test.ts` | 2 | 0 | 0 |
| `search.test.ts` | 3 | 0 | 0 |
| `security-actions.test.ts` | 4 | 0 | 0 |
| `security-boundaries.test.ts` | 18 | 0 | 0 |
| `security-remediation.test.ts` | 8 | 0 | 0 |
| `sharing.test.ts` | 7 | 0 | 0 |
| `spendable.test.ts` | 3 | 0 | 0 |
| `statements.test.ts` | 7 | 0 | 0 |
| `support-admin-route.test.ts` | 3 | 0 | 0 |
| `support-cron-isolation.test.ts` | 3 | 0 | 0 |
| `support-inbox-separation.test.ts` | 4 | 0 | 0 |
| `support-operations.test.ts` | 9 | 0 | 0 |
| `support-permissions.test.ts` | 1 | 0 | 0 |
| `support-replies.test.ts` | 4 | 0 | 0 |
| `tools.test.ts` | 11 | 0 | 0 |
| `usability-routes.test.ts` | 3 | 0 | 0 |
| `ux-flows.test.ts` | 7 | 0 | 0 |
| `valuation-source.test.ts` | 1 | 0 | 0 |
| `workspace-permissions.test.ts` | 5 | 0 | 0 |

### Casos de pagos y navegación, nombres exactos


#### billing-failure.test.ts

- passed · retains only HTTP classification, without reference/query/token details
- passed · limits paths and methods to known technical labels

#### billing-mail.test.ts

- passed · avisos de suscripción envía una sola vez el mismo resultado de pago
- passed · avisos de suscripción un error del proveedor permite reintentar sin dar el correo por enviado
- passed · avisos de suscripción no envía al destinatario anterior cuando cambia el titular de correo
- passed · avisos de suscripción un aviso de pago rechazado ya superado se suprime sin fingir entrega
- passed · avisos de suscripción una entrega incierta fuera de la ventana no se reenvía automáticamente

#### billing-provider-probe.test.ts

- passed · uses only fixed GETs and returns codes without exposing bodies, keys or references
- passed · filters provider error text through a fixed vocabulary
- passed · does not search payments when agreement authentication fails
- passed · fails closed without credentials

#### billing-retention.test.ts

- passed · deleting a paying account removes private data but preserves the business ledger and original metrics exclusion
- passed · a test account with no billing history is still removed completely

#### billing-return-route.test.ts

- passed · returns to the actual app, using the authenticated payer and the selected workspace
- passed · an approved query parameter cannot mark a payment as paid
- passed · expired sessions resume the payment return after signing in
- passed · does not bypass the second authentication factor
- passed · does not reconcile or select a workspace the payer does not own
- passed · repeated returns do not repeatedly synchronize the provider within a minute
- passed · an invalid workspace cannot reach billing processing

#### billing-return.test.ts

- passed · returns to the workspace owned by the signed-in payer
- passed · cannot select another owner's subscription: null
- passed · cannot select another owner's subscription: {"role":"VIEWER"}
- passed · cannot select another owner's subscription: {"role":"EDITOR"}
- passed · rejects malformed return workspace:
- passed · rejects malformed return workspace: ../app
- passed · rejects malformed return workspace: space?approved=1
- passed · rejects malformed return workspace: xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

#### billing-state-regressions.test.ts

- passed · authorization alone does not grant a paid period
- passed · a successful HTTP response without confirmed cancellation cannot mark the plan as cancelled
- passed · a pending payment cannot grant a paid period
- passed · a rejected payment cannot grant a paid period
- passed · a in_process payment cannot grant a paid period
- passed · a full refunded amount removes access even before the provider changes approved to refunded
- passed · a partial refund preserves the original access period
- passed · a duplicate notification cannot move the original expiration by one day
- passed · late events from a cancelled agreement preserve manually granted Pro
- passed · a changed reservation reference cannot assign the agreement
- passed · a payment for an unexpected amount 1 cannot grant Pro
- passed · a payment for an unexpected amount 74990 cannot grant Pro
- passed · workspace reconciliation follows pagination without creating or charging anything
- passed · uses the provider page size and handles absent totals (false)
- passed · uses the provider page size and handles absent totals (true)
- passed · does not interpret a provider validation error as an empty paid history
- passed · a time budget saves the committed payment cursor and the next pass resumes there

#### billing.test.ts

- passed · ciclo completo de suscripción una autorización ocurrida durante la comprobación final impide cancelar y reemplazar el contrato
- passed · ciclo completo de suscripción un cambio de precio posterior al resumen exige revisar otra vez antes de crear un contrato
- passed · ciclo completo de suscripción un intento rechazado no crea un ingreso aunque venga una fecha en el resumen
- passed · ciclo completo de suscripción confirmar el reemplazo de un intento sin pagar permite anual y conserva el trial
- passed · ciclo completo de suscripción una solicitud ya autorizada no puede reemplazarse usando una confirmación vieja
- passed · ciclo completo de suscripción pedir otro ciclo no cancela automáticamente el checkout abierto
- passed · ciclo completo de suscripción cambiar un cupón tampoco descarta una solicitud automáticamente
- passed · ciclo completo de suscripción un checkout sin autorizar cancelado por el proveedor no da de baja el trial ni envía una baja de la app
- passed · ciclo completo de suscripción descartar expresamente un checkout conserva el trial y es idempotente
- passed · ciclo completo de suscripción descartar el anual pendiente no cancela el mensual que ya está activo
- passed · ciclo completo de suscripción descartar no cancela una solicitud que ya pasó a autorizada en Mercado Pago
- passed · ciclo completo de suscripción un fallo del proveedor al descartar conserva la solicitud y el trial
- passed · ciclo completo de suscripción un pago real notificado después de cancelar el checkout conserva su cobertura sin renovar
- passed · ciclo completo de suscripción un período gratuito ACTIVE permite contratar monthly sin perder días
- passed · ciclo completo de suscripción un período gratuito ACTIVE permite contratar yearly sin perder días
- passed · ciclo completo de suscripción cambiar un mensual programado durante el trial a anual conserva el inicio y detiene el mensual
- passed · ciclo completo de suscripción retomar una solicitud conserva importe y cupón sin crear otro acuerdo
- passed · ciclo completo de suscripción retomar un checkout ya autorizado actualiza el estado y no repite la compra
- passed · ciclo completo de suscripción recibir el pago antes del webhook de autorización habilita el período correcto
- passed · ciclo completo de suscripción la prueba dura 14 días, es de un solo uso y no pisa pagos
- passed · ciclo completo de suscripción una autorización en curso impide cambiar a un plan manual
- passed · ciclo completo de suscripción autorizar sin pago no regala Pro; el pago aprobado sí
- passed · ciclo completo de suscripción reutiliza el mismo checkout y evita altas duplicadas
- passed · ciclo completo de suscripción serializa dos solicitudes concurrentes sin crear dos autorizaciones
- passed · ciclo completo de suscripción no cobra antes de la prueba, incluso si le quedan minutos
- passed · ciclo completo de suscripción cancelar conserva exactamente el período cubierto y no cobra otro
- passed · ciclo completo de suscripción la acción y el webhook de una misma baja crean un solo aviso
- passed · ciclo completo de suscripción la intención de baja sobrevive a un fallo del proveedor y puede recuperarse
- passed · ciclo completo de suscripción la renovación duplicada no suma dos meses
- passed · ciclo completo de suscripción un rechazo no corta otro período pagado ni extiende la fecha
- passed · ciclo completo de suscripción un pago todavía pendiente impide contratar de nuevo incluso después de cancelar el contrato
- passed · ciclo completo de suscripción una devolución total revoca su período
- passed · ciclo completo de suscripción una devolución parcial mantiene el período y conserva el importe devuelto
- passed · ciclo completo de suscripción un aprobado atrasado sin versión no revierte un reembolso final
- passed · ciclo completo de suscripción devolver un pago anterior no revoca una renovación válida
- passed · ciclo completo de suscripción un contracargo no deja acceso indefinido
- passed · ciclo completo de suscripción pasar a anual empieza al terminar lo pagado y cancela mensual
- passed · ciclo completo de suscripción si no se puede detener el acuerdo anterior no confirma el cambio
- passed · ciclo completo de suscripción un webhook viejo no revive un acuerdo cancelado
- passed · ciclo completo de suscripción recupera una baja si la base falla después del PUT confirmado sin duplicar el período ni los eventos
- passed · ciclo completo de suscripción un reembolso tardío actualiza el ledger archivado sin recrear acceso ni enviar avisos al usuario eliminado
- passed · ciclo completo de suscripción verifica importe y moneda antes de habilitar Pro
- passed · ciclo completo de suscripción al borrar desde administración detiene todos los cobros
- passed · ciclo completo de suscripción un fallo de cancelación impide borrar la cuenta y conserva el vínculo
- passed · fechas y límites exactos respeta el día local del proveedor cuando el débito cruza medianoche UTC
- passed · fechas y límites exactos usa el próximo débito informado por el proveedor y no lo mueve por un reenvío
- passed · fechas y límites exactos 2027-01-31 + monthly termina 2027-02-28
- passed · fechas y límites exactos 2028-01-31 + monthly termina 2028-02-29
- passed · fechas y límites exactos 2028-02-29 + yearly termina 2029-02-28
- passed · fechas y límites exactos 2026-12-31 + monthly termina 2027-01-31
- passed · fechas y límites exactos un ACTIVE de MP vencido es Gratis; una concesión manual permanente sigue Pro

#### landing-purchase.test.ts

- passed · signed intent preserves the selected annual quote and rejects tampering, expiry and wrong secret
- passed · a verified free owner goes directly to the single checkout using the monthly quote
- passed · a verified free owner goes directly to the single checkout using the yearly quote
- passed · a trial without a contract can buy either cycle while preserving its final date
- passed · a creating agreement opens Mi plan without creating or replacing any checkout
- passed · a uncertain agreement opens Mi plan without creating or replacing any checkout
- passed · a pending agreement opens Mi plan without creating or replacing any checkout
- passed · a authorized agreement opens Mi plan without creating or replacing any checkout
- passed · a paused agreement opens Mi plan without creating or replacing any checkout
- passed · a pending payment remains in Mi plan even without a local active agreement
- passed · a canceled but covered account returns to the app; after expiry it can contract again
- passed · an active subscription with a rejected renewal cannot create a new subscription
- passed · archived workspaces and non-owners cannot start a checkout

#### public-plan-route.test.ts

- passed · no subscription metadata is exposed without a complete session: none
- passed · no subscription metadata is exposed without a complete session: second-factor
- passed · the landing receives the same trial classification and purchase options as the app
- passed · a subscribed trial remains free access with a scheduled contract instead of another purchase
- passed · an unresolved checkout disables both new purchases and upgrades
- passed · shared users receive no billing management permissions

#### public-plan.test.ts

- passed · offers the annual upgrade to the owner of an active monthly subscription
- passed · does not offer another annual subscription to an annual payer
- passed · members cannot upgrade a subscription owned by someone else
- passed · manual Pro is not presented as a paid monthly subscription
- passed · trial accounts retain their trial offer instead of a monthly upgrade
- passed · CANCELED coverage is preserved without offering an active monthly upgrade
- passed · PAST_DUE coverage is preserved without offering an active monthly upgrade
- passed · missing or expired coverage cannot offer a monthly upgrade
- passed · missing or expired coverage cannot offer a monthly upgrade
- passed · missing or expired coverage cannot offer a monthly upgrade
- passed · free accounts do not have a paid billing cycle
- passed · a current free period remains a trial with status TRIALING and permits either cycle
- passed · a current free period remains a trial with status ACTIVE and permits either cycle
- passed · authorization of monthly keeps the remaining trial and blocks a second subscription
- passed · authorization of yearly keeps the remaining trial and blocks a second subscription
- passed · cancelling during the trial preserves the free days and allows a new scheduled choice
- passed · a creating checkout blocks another contract and annual change
- passed · a uncertain checkout blocks another contract and annual change
- passed · a pending checkout blocks another contract and annual change
- passed · a pending annual change does not present its amount as the active monthly price
- passed · a rejected renewal preserves covered access and asks to review payment instead of buying again
- passed · resubscription after cancellation starts after the period already paid
- passed · an expired free period does not become perpetual Pro with status TRIALING
- passed · an expired free period does not become perpetual Pro with status ACTIVE
- passed · an expired free period does not become perpetual Pro with status CANCELED
- passed · the access boundary is exact and retains no extra trial day
- passed · a perpetual manual grant neither expires nor offers another charge
- passed · a payment covering beyond the old trial survives its expiration
- passed · a guest cannot buy, resume, upgrade or cancel: creating
- passed · a guest cannot buy, resume, upgrade or cancel: pending
- passed · a guest cannot buy, resume, upgrade or cancel: authorized
