# Arquitectura, inventarios y mantenibilidad

24/11/2026 · `f018d3d` · Sin modificaciones de código/configuración.

## Arquitectura detectada

Monolito Next16.4.6 App Router con React19.3.1 y TypeScript5.9.3. Server Components, Server Actions y Route Handlers; Prisma7.10.1 con adaptador pg/PostgreSQL, Decimal10.6.0, Zod4.6.7, Tailwind4.3.5 y CSS propio. Node>=22; pruebas Vitest4.1.12 y PGlite0.5.16. Hosting Vercel, región declarada sfo1; Railway como proveedor DB según documentación/configuración del producto. No se revalidó plan cloud contratado ni región real de DB.

```mermaid
flowchart TB
 B[Navegador: landing / app / admin] --> N[Next SSR + componentes cliente]
 N --> A[Actions y Route Handlers]
 A --> U[Sesiones / roles / workspace / plan efectivo]
 U --> S[Servicios server: ledger / forecast / billing / support]
 S --> P[Prisma + pg]
 P --> DB[(PostgreSQL)]
 S --> MP[Mercado Pago API]
 MP --> W[Webhook firmado]
 W --> S
 S --> O[Outbox y JobLease]
 O --> R[Resend]
 G[Google OIDC] --> U
 J[Scheduler / conciliación] --> S
 M[Health y monitor externo] --> A
```

## Organización

`src/app`: rutas públicas, privadas, admin, APIs y actions. `src/components`: interfaz compartida y módulos interactivos. `src/server`: reglas de negocio y persistencia. `src/lib`: dinero/fechas/autenticación/seguridad/catálogos/formatos. `src/content`: guías y legales. `prisma`: schema y migraciones. `tests`: regresiones unitarias e integración. `scripts`: build checks, backup/restore, utilidades operativas. `public`: íconos y service worker.

Planes y catálogo están centralizados en `plan-features.ts`/`plans.ts`; límites Gratis5cuentas/3objetivos y funciones Pro consultadas por backend. Configuración comercial permite funciones gratuitas adicionales; no codificar en UI otra lista contradictoria.

Autenticación propia de app y separada de admin, con Google OIDC y contraseña/TOTP para app. Multi-tenant por workspace, memberships OWNER/EDITOR/VIEWER; admin con permisos por función. No se comprobó RLS activo. Dinero en Decimal(18,2), tasas con mayor precisión; F02 demuestra límite monetario para BTC. FKs normales no sustituyen pertenencia de workspace; accountId de recurrencia es escalar y requiere F03.

## Qué está bien diseñado

- Saldo derivado del libro, no contador mutable sin trazabilidad; transacciones y locks en operaciones sensibles.
- Separación entre contrato PSP, invoice, acceso efectivo y seguimiento comercial.
- Webhooks verifican API, idempotencia y eventos fuera de orden; outbox y JobLease durables.
- Código de permisos en servidor; no usar un botón oculto como defensa.
- Migraciones versionadas; CI PostgreSQL16 aislado, generate/typecheck/tests/build/check-build.
- Tokens y secretos no se imprimieron en este informe; `.env` y respaldos reales no se copiaron.

## Deuda técnica con beneficio concreto de corregir

1. F01–F03: contratos de validación de moneda y referencias heterogéneos. Centralizar validadores pequeños usados por alta/edición, con tests que expresen invariantes. No hacer refactor general del ledger por estilo.
2. F04: coherencia transaccional entre política de cupón y compromiso remoto. Diseñar reserva y compensación explícitas; no esconder error del webhook ni otorgar acceso desde retorno.
3. F08–F10: mantenimiento en render, agregaciones y pools. Instrumentar antes de separar servicios; jobs/lotes/SQL suelen bastar.
4. `globals.css` tiene1.380líneas; reglas responsive repartidas entre global/mobile/site/landing aumentan riesgo de overrides. Extraer componentes sólo al tocar áreas medidas, con snapshots de regresión. No hay prueba de que todo ese CSS sea muerto.
5. `modules.ts`, `app.ts`, `billing.ts`, `cards.ts` y `io.ts` concentran responsabilidades. Extraer validaciones/contratos cuando se modifiquen; mantener compatibilidad de acciones, datos y claves de idempotencia.
6. Cuatro familias tipográficas; revisar uso y carga F19. No sustituir todo por una nueva librería de UI.
7. Código preparado pero inactivo de recepción email y preferencias de marketing es capacidad aplazada, no basura para borrar. Etiquetar estado operativo.

## Despliegue y procesos programados

`package.json:vercel-build` ejecuta prisma generate, migrate deploy y next build. `vercel.json` tiene bloqueos de ramas concretas y schedules diario11UTC y cobros cada15min. No declarar inválido `schedules` por recordar una versión vieja de Vercel: la [documentación actual](https://vercel.com/docs/project-configuration/vercel-json) reconoce migración de crons a Schedules. La efectiva ejecución/autorización/plan de la cuenta no se verificó en este turno.

`api/cron/cobros` autentica y llama mantenimiento con lease; concilia en lotes40 y presupuesto60s, outbox100/30s, alertas de soporte acotadas. `api/cron/diario` atiende tareas diarias. `salud.yml` consulta disponibilidad/operaciones cada5min con secreto de lectura; no dispara cobros por sí mismo. F06: preview nunca debe usar DB productiva para migrate deploy. F07: restore no se acredita sólo por existir scripts.

## Variables por función — nombres, nunca valores

DB: DATABASE_URL/DB_POOL_MAX. App: APP_URL/AUTH_SECRET. Google: GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET. Pago: MP_ACCESS_TOKEN/MP_WEBHOOK_SECRET. Email: RESEND_API_KEY/EMAIL_FROM/SUPPORT_EMAIL_FROM. Operación: CRON_SECRET/OPERATIONS_MONITOR_SECRET según helper. Recepción aplazada: SUPPORT_INBOUND_ENABLED/SUPPORT_RECEIVING_DOMAIN/RESEND_RECEIVING_API_KEY/RESEND_WEBHOOK_SECRET. Push: claves públicas/privadas VAPID según configuración. Inventariar permisos/rotación/entorno en gestor de secretos; no poner valores en Markdown.

## Cobertura técnica y límites

591tests aprobaron,2omitidos por PostgreSQL multipool local. Typecheck y build local pasaron. No hay script lint en package.json: no se informa lint aprobado. CI sí configura prueba multipool; falta ejecución nueva comprobada de ese pipeline en esta auditoría. No se midió cobertura de líneas/ramas ni se certificó código muerto por no aparecer en una navegación.

Los inventarios siguientes se generan desde el árbol del commit. Inventariar una ruta no significa probar todos sus estados. Ruta privada necesita sesión/membresía; mutaciones además permiso de escritura/plan, y administración sus permisos específicos. GET webhook no debe convertirse en operación financiera; controles exactos dependen del handler.

## Inventario generado del árbol

84 páginas, 28 Route Handlers, 58 modelos, 30 directorios de migración, 58 índices compuestos declarados con @@index y 13 restricciones @@unique. No incluye índices implícitos de PK/unique simple.

### Páginas

| Ruta | Archivo | Superficie |
|---|---|---|
| `/[doc]` | `src/app/(legal)/[doc]/page.tsx` | Pública o flujo con token/intención según ruta |
| `/admin/actividad` | `src/app/admin/(panel)/actividad/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/ajustes` | `src/app/admin/(panel)/ajustes/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/cobros` | `src/app/admin/(panel)/cobros/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/comunicaciones` | `src/app/admin/(panel)/comunicaciones/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/consultas/[id]` | `src/app/admin/(panel)/consultas/[id]/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/consultas` | `src/app/admin/(panel)/consultas/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/equipo` | `src/app/admin/(panel)/equipo/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/finanzas` | `src/app/admin/(panel)/finanzas/page.tsx` | Admin; autorización por permiso del handler |
| `/admin` | `src/app/admin/(panel)/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/sistema` | `src/app/admin/(panel)/sistema/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/soporte/[kind]/[id]` | `src/app/admin/(panel)/soporte/[kind]/[id]/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/soporte/avisos` | `src/app/admin/(panel)/soporte/avisos/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/soporte` | `src/app/admin/(panel)/soporte/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/soporte/respuestas` | `src/app/admin/(panel)/soporte/respuestas/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/usuarios/[id]` | `src/app/admin/(panel)/usuarios/[id]/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/usuarios` | `src/app/admin/(panel)/usuarios/page.tsx` | Admin; autorización por permiso del handler |
| `/admin/ingresar` | `src/app/admin/ingresar/page.tsx` | Admin; autorización por permiso del handler |
| `/app/alertas` | `src/app/app/alertas/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/ayuda` | `src/app/app/ayuda/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/buscar` | `src/app/app/buscar/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/calendario` | `src/app/app/calendario/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/categorias` | `src/app/app/categorias/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/cereal/[id]` | `src/app/app/cereal/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/cereal` | `src/app/app/cereal/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/configuracion` | `src/app/app/configuracion/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/contratar` | `src/app/app/contratar/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/cuentas/[id]` | `src/app/app/cuentas/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/cuentas` | `src/app/app/cuentas/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/deudas/[id]` | `src/app/app/deudas/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/deudas` | `src/app/app/deudas/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/flujo` | `src/app/app/flujo/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/importar` | `src/app/app/importar/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/informes` | `src/app/app/informes/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/inversiones` | `src/app/app/inversiones/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/movimientos/[id]` | `src/app/app/movimientos/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/movimientos/nuevo` | `src/app/app/movimientos/nuevo/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/movimientos` | `src/app/app/movimientos/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/movimientos/preferencias` | `src/app/app/movimientos/preferencias/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/objetivos` | `src/app/app/objetivos/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app` | `src/app/app/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/patrimonio` | `src/app/app/patrimonio/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/presupuestos/detalle` | `src/app/app/presupuestos/detalle/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/presupuestos` | `src/app/app/presupuestos/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/presupuestos/trasladar` | `src/app/app/presupuestos/trasladar/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/proximos/[id]` | `src/app/app/proximos/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/proximos` | `src/app/app/proximos/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/recurrentes/costos` | `src/app/app/recurrentes/costos/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/recurrentes` | `src/app/app/recurrentes/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/resumen` | `src/app/app/resumen/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/revision` | `src/app/app/revision/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/simulador` | `src/app/app/simulador/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/tarjetas/[id]` | `src/app/app/tarjetas/[id]/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/app/tarjetas` | `src/app/app/tarjetas/page.tsx` | Sesión y workspace; escritura/plan según operación |
| `/bienvenida` | `src/app/bienvenida/page.tsx` | Pública o flujo con token/intención según ruta |
| `/confirmar-correo` | `src/app/confirmar-correo/page.tsx` | Pública o flujo con token/intención según ruta |
| `/consulta/[token]` | `src/app/consulta/[token]/page.tsx` | Pública o flujo con token/intención según ruta |
| `/contacto` | `src/app/contacto/page.tsx` | Pública o flujo con token/intención según ruta |
| `/continuar-compra` | `src/app/continuar-compra/page.tsx` | Pública o flujo con token/intención según ruta |
| `/correos/baja` | `src/app/correos/baja/page.tsx` | Pública o flujo con token/intención según ruta |
| `/glosario` | `src/app/glosario/page.tsx` | Pública o flujo con token/intención según ruta |
| `/guias/[slug]` | `src/app/guias/[slug]/page.tsx` | Pública o flujo con token/intención según ruta |
| `/guias` | `src/app/guias/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/conversor-de-monedas` | `src/app/herramientas/conversor-de-monedas/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/cuotas` | `src/app/herramientas/cuotas/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/fondo-de-emergencia` | `src/app/herramientas/fondo-de-emergencia/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas` | `src/app/herramientas/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/plazo-fijo` | `src/app/herramientas/plazo-fijo/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/prestamo` | `src/app/herramientas/prestamo/page.tsx` | Pública o flujo con token/intención según ruta |
| `/herramientas/presupuesto-50-30-20` | `src/app/herramientas/presupuesto-50-30-20/page.tsx` | Pública o flujo con token/intención según ruta |
| `/ingresar` | `src/app/ingresar/page.tsx` | Pública o flujo con token/intención según ruta |
| `/invitacion/[token]` | `src/app/invitacion/[token]/page.tsx` | Pública o flujo con token/intención según ruta |
| `/novedades` | `src/app/novedades/page.tsx` | Pública o flujo con token/intención según ruta |
| `/offline` | `src/app/offline/page.tsx` | Pública o flujo con token/intención según ruta |
| `/` | `src/app/page.tsx` | Pública o flujo con token/intención según ruta |
| `/productores` | `src/app/productores/page.tsx` | Pública o flujo con token/intención según ruta |
| `/quienes-somos` | `src/app/quienes-somos/page.tsx` | Pública o flujo con token/intención según ruta |
| `/recuperar/[token]` | `src/app/recuperar/[token]/page.tsx` | Pública o flujo con token/intención según ruta |
| `/recuperar` | `src/app/recuperar/page.tsx` | Pública o flujo con token/intención según ruta |
| `/registro` | `src/app/registro/page.tsx` | Pública o flujo con token/intención según ruta |
| `/reporte` | `src/app/reporte/page.tsx` | Pública o flujo con token/intención según ruta |
| `/seguridad` | `src/app/seguridad/page.tsx` | Pública o flujo con token/intención según ruta |
| `/verificar` | `src/app/verificar/page.tsx` | Pública o flujo con token/intención según ruta |
| `/verificar-correo/[token]` | `src/app/verificar-correo/[token]/page.tsx` | Pública o flujo con token/intención según ruta |

### Route Handlers y métodos exportados

Los métodos se extraen del código, no de escaneo activo. Encabezados HEAD pueden ser resueltos por Next aunque sólo se exporte GET.

| Ruta | Métodos | Archivo / control a verificar |
|---|---|---|
| `/admin/api/soporte` | GET, POST | `src/app/admin/api/soporte/route.ts` · Admin; autorización por permiso del handler |
| `/admin/export/[kind]` | GET | `src/app/admin/export/[kind]/route.ts` · Admin; autorización por permiso del handler |
| `/admin/export/cuenta/[id]` | GET | `src/app/admin/export/cuenta/[id]/route.ts` · Admin; autorización por permiso del handler |
| `/api/auth/google/callback` | GET | `src/app/api/auth/google/callback/route.ts` · OAuth/state/PKCE según fase |
| `/api/auth/google` | GET | `src/app/api/auth/google/route.ts` · OAuth/state/PKCE según fase |
| `/api/comunicaciones/baja` | POST | `src/app/api/comunicaciones/baja/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/cron/cobros` | GET | `src/app/api/cron/cobros/route.ts` · Secreto operativo; no invocar durante audit |
| `/api/cron/diario` | GET | `src/app/api/cron/diario/route.ts` · Secreto operativo; no invocar durante audit |
| `/api/health/operaciones` | GET | `src/app/api/health/operaciones/route.ts` · Secreto operativo; no invocar durante audit |
| `/api/health` | GET | `src/app/api/health/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/inversiones/buscar` | GET | `src/app/api/inversiones/buscar/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/mi-plan` | GET | `src/app/api/mi-plan/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/pagos/mercadopago` | POST | `src/app/api/pagos/mercadopago/route.ts` · Firma MP y consulta API |
| `/api/push/aviso` | GET | `src/app/api/push/aviso/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/push/prueba` | POST | `src/app/api/push/prueba/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/push/suscribir` | POST, DELETE | `src/app/api/push/suscribir/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/rapido` | GET | `src/app/api/rapido/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/soporte/chat` | GET, POST | `src/app/api/soporte/chat/route.ts` · Revisar contrato individual; no todos públicos |
| `/api/webhooks/resend` | POST | `src/app/api/webhooks/resend/route.ts` · Flag + firma Svix |
| `/app/configuracion/mis-datos` | GET | `src/app/app/configuracion/mis-datos/route.ts` · Sesión y workspace; escritura/plan según operación |
| `/app/exportar/excel` | GET | `src/app/app/exportar/excel/route.ts` · Sesión y workspace; escritura/plan según operación |
| `/app/exportar/movimientos` | GET | `src/app/app/exportar/movimientos/route.ts` · Sesión y workspace; escritura/plan según operación |
| `/app/exportar/respaldo` | GET | `src/app/app/exportar/respaldo/route.ts` · Sesión y workspace; escritura/plan según operación |
| `/icons/[size]` | GET | `src/app/icons/[size]/route.tsx` · Pública o flujo con token/intención según ruta |
| `/invitacion/[token]/continuar` | GET | `src/app/invitacion/[token]/continuar/route.ts` · Pública o flujo con token/intención según ruta |
| `/pagos/volver` | GET | `src/app/pagos/volver/route.ts` · Pública o flujo con token/intención según ruta |
| `/soporte/abrir` | GET | `src/app/soporte/abrir/route.ts` · Pública o flujo con token/intención según ruta |
| `/suscribirme` | GET | `src/app/suscribirme/route.ts` · Pública o flujo con token/intención según ruta |

### Server Actions

No son endpoints REST adicionales con URL propia. Requieren revisar permisos dentro de la acción y su servicio.

| Archivo | Funciones exportadas detectadas |
|---|---|
| `src/app/actions/admin.ts` | `adminCaseToolsAction`, `adminLogoutAction`, `adminDevLoginAction`, `adminSetPlanAction`, `adminGiftProAction`, `adminSuspendAction`, `adminReset2faAction`, `adminCloseSessionsAction`, `adminDeleteAccountAction`, `adminAddGrantAction`, `adminDeleteGrantAction`, `adminCreateCouponAction`, `adminToggleCouponAction`, `adminCancelSubAction`, `adminReplyTicketAction`, `adminCloseTicketAction`, `adminTicketPriorityAction`, `adminSaveReplyAction`, `adminDeleteReplyAction`, `adminSaveAnnouncementAction`, `adminClearAnnouncementAction`, `adminSendCampaignAction`, `adminAddNewsAction`, `adminDeleteNewsAction`, `adminAddCostAction`, `adminDeleteCostAction`, `adminSavePlansAction`, `adminSaveSystemAction`, `adminAddMemberAction`, `adminSetRoleAction`, `adminRemoveMemberAction`, `adminRevokeSessionAction`, `adminReplyContactAction`, `adminContactStatusAction`, `adminSaveContactAction`, `adminAddExpenseAction`, `adminSettlementAction`, `adminExcludeMetricsAction` |
| `src/app/actions/app.ts` | `finishOnboardingAction`, `createAccountAction`, `updateAccountAction`, `reorderAccountsAction`, `toggleAccountAction`, `reconcileAction`, `createMovementAction`, `linkToPendingAction`, `payObligationAction`, `quickConfirmAction`, `cancelObligationAction`, `createCategoryAction`, `updateProfileAction`, `saveModulesAction`, `start2faAction`, `twoFactorQr`, `confirm2faAction`, `disable2faAction`, `revokeOtherSessionsAction`, `updateMovementAction`, `updateObligationAction`, `deleteObligationAction`, `bulkPayAction`, `bulkMovementsAction`, `deleteMovementAction`, `setBigTextAction`, `resendVerifyAction`, `verifyEmailCodeAction`, `emailRemindersAction`, `deleteCategoryAction`, `deleteMyAccountAction`, `updateCategoryAction` |
| `src/app/actions/auth.ts` | `signupAction`, `loginAction`, `verifyLoginCodeAction`, `logoutAction`, `requestResetAction`, `resetPasswordAction` |
| `src/app/actions/chat-admin.ts` | `adminReadSupportNoticesAction`, `adminChatHelpAction`, `adminChatStateAction` |
| `src/app/actions/communications.ts` | `saveCommunicationPreferencesAction` |
| `src/app/actions/contact.ts` | `contactAction` |
| `src/app/actions/modules.ts` | `createRuleAction`, `changeRuleAction`, `saveRuleAction`, `setRuleEndAction`, `deleteRuleAction`, `pauseRuleAction`, `endRuleAction`, `createCardAction`, `updateCardAction`, `deleteCardAction`, `setCycleAction`, `cardPurchaseAction`, `cardRefundAction`, `advancePlanAction`, `addSubscriptionAction`, `endSubscriptionAction`, `createDebtAction`, `updateDebtAction`, `deleteDebtAction`, `cancelDebtAction`, `payDebtOnAccountAction`, `saveBudgetAction`, `copyBudgetAction`, `createGoalAction`, `editGoalAction`, `contributeAction`, `updateGoalPlanAction`, `deleteGoalAction`, `createInvestmentAction`, `createHoldingAction`, `holdingTradeAction`, `deleteInvestmentAction`, `deleteAssetAction`, `manualPriceAction`, `investmentMoveAction`, `valuationAction`, `createAssetAction`, `rateAction`, `grainSaleAction`, `updateGrainSaleAction`, `deleteGrainSaleAction`, `changeMonthlyGrainAction`, `stopMonthlyGrainAction`, `grainStockAction`, `deleteGrainStockAction`, `monthlyGrainAction`, `importAction`, `revertImportAction`, `startTrialAction`, `supportTicketAction`, `checkoutAction`, `discardCheckoutAction`, `cancelPlanAction`, `loadStatementAction`, `readStatementPdfAction`, `readDebtPdfAction`, `projectedAction`, `saveScenarioAction`, `deleteScenarioAction`, `prepayDebtAction`, `refinanceDebtAction` |
| `src/app/actions/purchase.ts` | `landingCheckoutAction`, `continueLandingCheckoutAction` |
| `src/app/actions/recovery.ts` | `generateRecoveryCodesAction` |
| `src/app/actions/sharing.ts` | `inviteAction`, `revokeInviteAction`, `changeRoleAction`, `removeMemberAction`, `leaveWorkspaceAction`, `switchWorkspaceAction`, `acceptInviteAction` |
| `src/app/actions/support.ts` | `supportFollowupAction` |

### Modelos

`User`, `CommunicationPreference`, `RecoveryCode`, `Session`, `Workspace`, `Membership`, `Subscription`, `Account`, `Category`, `Transaction`, `Obligation`, `RecurringRule`, `Debt`, `DebtInstallment`, `CreditCard`, `CardStatement`, `InstallmentPlan`, `CardCycle`, `CardSubscription`, `Budget`, `BudgetLine`, `Scenario`, `Goal`, `GoalContribution`, `Investment`, `InvestmentMovement`, `Valuation`, `Asset`, `GrainSale`, `PushSubscription`, `WorkspaceInvite`, `GrainStock`, `ExchangeRate`, `ImportBatch`, `AuditLog`, `AppSetting`, `SupportTicket`, `PasswordReset`, `Invoice`, `BillingAgreement`, `EmailOutbox`, `AdminMember`, `AdminSession`, `Coupon`, `ProGrant`, `CompanyCost`, `ProductNews`, `EmailCampaign`, `ContactMessage`, `SupportReplyLease`, `AdminSupportNotice`, `SupportMessage`, `ChatSession`, `PaymentEvent`, `ProductActivity`, `CompanyExpense`, `Quote`, `JobLease`

### Migraciones

- `20261106000000_init`
- `20261106010000_country`
- `20261106020000_modules`
- `20261107000000_reset_reminders_invoices`
- `20261107120000_google_login`
- `20261108000000_admin_panel`
- `20261108010000_housekeeping`
- `20261108020000_category_index`
- `20261109000000_contact_messages`
- `20261110000000_referrals`
- `20261111000000_grain_estimated`
- `20261111010000_grain_stock`
- `20261111030000_user_big_text`
- `20261111040000_shared_workspace`
- `20261111050000_push_subscriptions`
- `20261112010000_account_position`
- `20261112020000_cards_pro`
- `20261112030000_card_mode`
- `20261112040000_holdings`
- `20261112050000_perf_indexes`
- `20261112060000_scenarios`
- `20261114010000_debt_extras`
- `20261114090000_billing_periods_outbox`
- `20261115040000_audit_integrity`
- `20261115190000_business_support_finance`
- `20261116010000_audit_reliability`
- `20261116020000_guafra_chat`
- `20261116030000_support_operations`
- `20261117010000_budget_projection`
- `20261124090000_communication_preferences`

### Evidencia de servicios: anclas de funciones

| Servicio | Funciones relevantes y línea del commit |
|---|---|
| `src/server/recurring.ts` | applyWeekend:27, occurrences:35, amountFor:59, materialize:68, createRule:115, changeRuleFrom:152, pauseRule:195, setRuleEnd:203, deleteRule:212, endRule:227, nextOccurrence:234, projectedItems:244, materializeOccurrence:261 |
| `src/server/planning.ts` | budgetFor:13, saveBudget:46, copyBudget:62, budgetDetail:72, goalsOverview:91, addContribution:104, createGoal:114, editGoal:128 |
| `src/server/billing.ts` | billingConfig:23, startCheckout:72, resumeCheckout:146, discardPendingCheckout:162, setManualPlan:218, cancelSubscription:226, validSignature:248, applyNotification:429, reconcileWorkspaceBilling:475, reconcileBilling:484 |
| `src/server/landing-purchase.ts` | landingPurchase:10 |
| `src/server/plans.ts` | planFeatures:11, freeTrialAvailable:15, startFreeTrial:22, planSettings:34, priceLabel:42, savePlanSettings:47, effectivePlan:53, paidUntil:63, hasFeature:73 |
| `src/server/public-plan.ts` | publicPlan:19 |
| `src/server/payment-finance.ts` | paymentFinancialFields:15, recordPaymentEvents:29 |
| `src/server/admin-metrics.ts` | usdRate:10, toUsd:15, toArs:20, arsConverter:27, overview:40, signupsByDay:80, revenueByMonth:90, funnel:106, retention:116, byCountry:130, signupMethods:138, monthlyCosts:148 |
| `src/server/company-finance.ts` | settlementSettings:6, estimateNet:11, financeReport:14 |
| `src/server/budget-projection.ts` | budgetProjection:9 |
| `src/server/operations.ts` | operationsSnapshot:3 |
| `src/server/support-case-state.ts` | updateSupportCase:5 |
| `src/server/support-operations.ts` | lockSupportCase:15, activeSupportTeam:23, notifySupportTeam:32, clearSupportNotices:54, staffNoticeStillRelevant:57, supportLease:69, assertSupportEditor:90, releaseSupportEditor:95, manageSupportCase:98, runSupportOverdueAlerts:111 |
