# Cierre de implementación local · Somos Guafra

**Actualización vigente del 03/12:** implementación y pasada visual local cerradas con alcance documentado en [cierre-final-local-20261203.md](cierre-final-local-20261203.md). Suite actual: 762 pruebas de aplicación y 16 de despliegue aprobadas. Las notas de bloqueo y resultados anteriores de este archivo se conservan como historial, no como estado vigente. Publicación retenida por el dueño.

Implementación: 02/12/2026. Cierre documental: 03/12/2026, recuperando los resultados de la ejecución del 02/12. Rama `fix/integridad-local-20261124`, base `f018d3d7ce945f19dc384eb1b670605661f28750`. Este documento describe el árbol local, no la versión publicada. No autoriza un commit, push, migración remota ni despliegue.

## Dictamen y alcance

Se corrigieron los fallos reproducidos de moneda de presupuestos, precisión no representable, referencias de recurrencias, reservas de cupones, operaciones financieras parciales, reenvíos de formularios, stock de cereal y mezcla de contratos de suscripción. Se incorporaron controles de despliegue y mejoras acotadas de consultas, exportaciones y presentación. No se reconstruyeron datos históricos ni se ejecutaron operaciones de dinero real.

La revisión de cierre encontró además N01 (P1): el respaldo JSON del espacio no separaba la facturación del dueño al descargarlo un invitado. Se corrigieron ruta y servicio, manteniendo los datos compartidos y excluyendo facturación para EDITOR/VIEWER. [Diagnóstico y pruebas de descargas](verificacion-descargas-20261202.md). Es una corrección local; no afirmar que producción ya incorpora esta protección.

No se declara «sin errores» ni una auditoría visual completa. Las pruebas demuestran los escenarios que ejecutan; no certifican todas las combinaciones de uso ni la configuración efectiva de proveedores. Los límites abiertos se distinguen abajo de las correcciones aplicadas. No se ocultan bajo una puntuación de 100.

La auditoría del 24/11 conserva su diagnóstico original. Los resultados de esta implementación no deben reescribir retroactivamente sus observaciones ni presentarse como ya publicados.

## Arquitectura que se conserva

Next.js 16.4.6, React 19.3.1 y TypeScript 5.9.3; App Router, acciones de servidor y handlers HTTP. PostgreSQL mediante Prisma 7.10.1 y adaptador `pg`; Decimal para cálculos. Servicios del dominio en `src/server`, autenticación y permisos en servidor, datos separados por espacio. Landing, aplicación y administración comparten repositorio y mantienen su branding.

Mercado Pago gestiona acuerdos y pagos; la aplicación distingue contrato, factura/cobertura y acceso. Resend se usa para comunicaciones transaccionales. Las conversaciones de soporte se responden en la web; recibir respuestas por correo continúa desactivado por decisión del dueño. No se agregaron campañas ni servicios pagos.

El inventario original de módulos, endpoints, permisos e integraciones se conserva en [auditoría técnica](auditoria-integral-20261124-f018d3d/AUDIT_TECHNICAL.md), [auditoría funcional](auditoria-integral-20261124-f018d3d/AUDIT_FUNCTIONAL.md) y [seguridad](auditoria-integral-20261124-f018d3d/AUDIT_SECURITY.md).

## Qué cambió y cómo se valida

| Área / hallazgos | Corrección local y ubicación | Evidencia de regresión | Límite residual |
|---|---|---|---|
| Presupuestos / F01 | `planning.ts`, páginas/acciones de presupuesto: respetar moneda guardada, copia y traslado; no reinterpretar ARS como USD | `audit-money-integrity`, `budget-projection`, `budget-carry` | No se convierten presupuestos ni se permiten varios por moneda/mes automáticamente |
| Precisión / F02 | Validación antes de guardar en ledger, módulos e importadores; cantidades/precios/cotizaciones según columnas | `extended-money-integrity`, `grain-stock-integrity` | No es soporte monetario BTC de ocho decimales ni reparación de datos anteriores |
| Recurrencias / F03 | Cuenta propia, activa, de tipo y moneda válidos; categoría consistente en alta y edición | `audit-money-integrity`, `extended-money-integrity` | No se limpian referencias históricas por suposición |
| Cupones / F04 | Reserva con bloqueo y capacidad compartida; honrar precio de contrato validado aunque cambie el cupón | `billing`, `postgres-concurrency` | Proveedor simulado; no representa un pago sandbox |
| Dependencias / F05 | Override acotado de Effect 3.22.1 y actualización compatible de cross-spawn 7.1.2 | Audit, generate, tipos, build y suite | Cero advisories no demuestra ausencia de vulnerabilidades desconocidas |
| Despliegue / F06 | `deployment-policy.mjs`, `vercel-build.mjs`: preview bloqueado, migración separada, error de historia detiene build | `deployment-policy.test.mjs`, `deployment-status.test.ts` | Revisar configuración efectiva de Vercel antes de publicar |
| Respaldo operativo / F07 | Texto temporal de PostgreSQL y comprobación de contenido al restaurar; rechazo de fechas antiguas ambiguas sin zona explícita | CLI local: 59 tablas y 1.072 filas; pruebas de corrupción/rollback | Retención externa, PITR y recuperación de infraestructura diferidos |
| Preparación / F08 | `workspace-preparation.ts`, contexto por petición, día local, misma promesa en proceso; recurrencias por lotes y cierre transaccional | `workspace-preparation`, `app-prepared-context`, `recurring-batches`, `card-closing-integrity` | Múltiples instancias pueden repetir trabajo idempotente; falta medir costo real antes de cambiar scheduler/fallback |
| Consultas / F09 | Agregación SQL de categorías, pagos, métricas y gastos; páginas y lotes en reportes/exportaciones | Pruebas `*-scale`, `*-batches`, snapshot multipool | Archivos finales e historiales anidados aún crecen en memoria |
| Conexiones / F10 | `database-pool.ts` valida entero positivo; predeterminado 5 | `database-pool` | Pool/región/proveedor y p95 bajo carga requieren entorno representativo |
| CSP / F11 | Observación pública opcional Report-Only, desactivada por defecto; sin recolector externo | `public-csp` | No activar bloqueo estricto sin resolver hidratación/caché y comprobar navegador |
| Concurrencia / F12 | Bloqueo por espacio, transacciones y recibos durables; pruebas con dos pools PostgreSQL reales | `postgres-concurrency`, `financial-atomicity`, `financial-retries` | CI remoto del futuro commit no ejecutado; no sustituye pruebas del PSP |
| UX / F13–F15 | Menú público móvil; búsqueda/mes agrupados; filtros progresivos, ayudas y controles de formularios | Revisión visual anterior y pruebas de experiencia; ver registro 30/11 | Navegador actual bloqueado; no certificar todos los píxeles/controles del árbol final |
| Checkout / F18 | `checkout-state.ts`, `plan-payment-context.ts`: no confundir solicitud con pago en proceso ni contrato anterior con vigente | `landing-purchase`, `public-plan-route`, `plan-payment-context`, API compilada | No cancelar por edad un pago o contrato remoto; revisar inconsistencias mediante conciliación |
| Rendimiento / F19 | CSS de acceso fuera de la landing; menos lecturas geométricas/esperas móviles de animación | CSS servido: 31.084 bytes sin comprimir menos; Lighthouse histórico documentado | Sin nuevo CWV de campo ni medición visual final; no prometer una mejora porcentual de velocidad |
| Mensajes / F21 | Comparación pública sin afirmaciones absolutas sobre todas las apps bancarias | Código de landing y smoke HTTP | No se hizo estudio de conversión con clientes |
| Agro, inversiones y deudas | Venta/edición/anulación y pagos atómicos; existencia consultada después del bloqueo; impedir stock negativo si se lleva control | `financial-atomicity`, `grain-stock-integrity`, multipool | Sin stock cargado se conserva seguimiento opcional; no se infiere stock histórico |
| Reenvíos | `operation-receipts.ts`, formularios optativos: mismo envío recupera resultado; conflicto de contenido se rechaza | `financial-retries`, multipool | No deduplicar montos iguales globalmente; otros pagos legítimos pueden tener igual importe |
| Correcciones de deuda | Reversión simple actualiza capital; cambios parciales inseguros de anticipos/cancelaciones se bloquean | `debt-payment-corrections` | Deshacer condiciones completas requiere historial versionado; no borrar una deuda real como sustituto |
| Descargas de Tus datos | `io.ts:exportBackup` y `admin-accounts.ts:exportAccountData`: una instantánea RepeatableRead por descarga, consultas principales de 500, formatos JSON v2/v4 conservados; invitado sin facturación del dueño, selección explícita de datos personales y mensajes públicos | `export-batches`, `product-experience`, `security-remediation`, `guafra-chat` y snapshot JSON con dos pools | Son descargas del espacio/de la cuenta, no recuperación operativa completa de la plataforma |

Los nombres abreviados de pruebas corresponden a archivos `tests/<nombre>.test.ts`. Las explicaciones de presupuestos, precisión, deuda, compra y stock se mantienen en Ayuda, `product-help.ts` y `chat-help.ts`; no se cambian condiciones legales por optimizar una consulta interna.

## Cobros: reglas que deben conservarse

1. El servidor determina precio, ciclo, elegibilidad y estado; el navegador no concede acceso por volver del checkout.
2. Gratis y trial pueden contratar; el trial no se presenta como un cliente que ya pagó. Un contrato pago vigente conserva su cobertura.
3. Una solicitud pendiente no prueba que haya dinero moviéndose. Un pago pendiente/en proceso/autorizado/en mediación exige verificación y bloquea nuevas operaciones que podrían duplicarlo.
4. El contrato vigente determina qué factura es una renovación. Un rechazo de otro contrato no contamina su estado. También se comprueba por separado dinero en proceso del espacio aunque falte el acuerdo local.
5. Webhooks, consulta al proveedor y conciliación son la fuente de confirmación. Repetir un aviso no debe duplicar factura ni cobertura. Las pruebas del proveedor usan mocks.
6. Cancelar renovación, vencer cobertura, cambiar ciclo, devolver dinero y eliminar cuenta son operaciones distintas. No se ejecuta ninguna de ellas por cerrar el navegador ni por marcar una intención comercial antigua.
7. Una solicitud de más de 24 horas recibe indicación de revisión; no se cancela automáticamente en Mercado Pago. No se incorpora un vencimiento ficticio para liberar reservas o mejorar métricas.

La matriz de estados, 28 escenarios financieros y las pruebas disponibles están en la auditoría funcional, complementada por [contexto de pagos](verificacion-local-20261202.md). Para afirmar verificación end-to-end externa sigue haciendo falta un entorno sandbox expresamente disponible; no se reemplaza con cargos reales.

## Clasificación de lo que permanece abierto

Decisión expresa del dueño, 03/12: Mercado Pago externo, verificación de infraestructura, respaldo cloud, recepción por correo y funciones que requieren otro diseño se dejan para más adelante. No se reactivan por continuar la revisión visual. La revisión visual final sigue solicitada y no se considera descartada.

Los hallazgos nuevos del cierre no sustituyen los IDs históricos F01–F21:

| ID | Categoría / prioridad | Evidencia e impacto | Corrección / complejidad | Validación |
|---|---|---|---|---|
| N01 | Permisos / P1 | Ruta de respaldo del espacio sin control de rol para suscripción/facturas: posible exposición de facturación del dueño a un miembro. No se confirmó uso en producción | Permiso de OWNER desde sesión y servicio cerrado por defecto; baja, 2–4 h orientativas con pruebas | Tres roles, contenido con/sin permiso y regresión de privacidad |
| N02 | Consistencia y memoria / P2 | Exportaciones JSON sin snapshot; reproducción con cuenta antigua/movimiento nuevo y consultas de 1.003 filas | RepeatableRead y lotes de 500; media, 4–8 h orientativas | Dos pools editando durante ambas descargas; archivo parcial rechazado; mismo formato |
| N03 | Integridad de registros / P1 | Stock 10, venta 12, recorte silencioso a cero; anular sumaba 12. Cantidades/precios con precisión mayor a la guardada impedían reconstruir importes | Validación dentro de transacción/bloqueo, stock opcional y precisión explícita; media, 6–12 h orientativas | Stock exacto, insuficiente, edición/cambio de cereal, anulación, reenvío y concurrencia |

Estos son riesgos de los registros y permisos de la aplicación, no evidencia de cargos reales, transferencias bancarias ni pérdida financiera efectiva. N01–N03 están corregidos en el árbol local; publicar sigue retenido por el dueño.

| Pendiente | Clasificación / prioridad | Qué falta y condición de cierre | Responsable o dependencia |
|---|---|---|---|
| Publicar GitHub/producción | Retenido por instrucción del dueño | Autorizar destino, commit y migración concretos, completar checklist | Dueño; no ejecutar todavía |
| Revisión visual local | Pasada cerrada / cobertura delimitada | Chrome nativo, pantallas con datos, desplegables y muestras claras/oscuras/móviles; [registro](revision-visual-local-20261203.md). Safari físico y teclado/zoom exhaustivos no certificados | Ver cierre final del 03/12; no sustituir muestra por todas las combinaciones posibles |
| PSP end-to-end | Sin evidencia externa / P1 antes de afirmar validación real | Sandbox: alta, rechazo, renovación, baja, pago tardío y retorno con navegador cerrado; nunca cobrar como prueba | Entorno de prueba; dueño lo aplazó anteriormente |
| Copia externa/PITR | Diferido por negocio / P1 operativo | Proveedor, retención/RPO/RTO, custodia de clave y restauración aislada | Planes cloud aplazados por el dueño |
| Preview, región, pooler, jobs cloud | Verificación externa / P1–P2 | Inspeccionar configuración efectiva y carga sin tocar producción sin autorización | Vercel/Railway y entorno aislado |
| CSP estricta pública | Endurecimiento / P2 | Compatibilidad de scripts Next, tema, analytics y JSON-LD sin romper caché/hidratación; comprobar primero en navegador | Revisión visual y medición |
| Bitcoin monetario de 8 decimales | Evolución de esquema / P2 | Política por moneda, migración, exportaciones y compatibilidad; diseño previo | No se sustituye por conversión ni reparación masiva |
| Deshacer refinanciación/anticipo/cancelación | Evolución de dominio / P2 | Snapshot de condiciones y efectos posteriores, confirmación de impacto, regresiones | Diseño de historial versionado |
| Reparación histórica | Operación de datos independiente / según caso | Evidencia por registro, propuesta reversible y autorización específica | No ejecutar UPDATE masivo ni inventar cantidades |
| Marketing / F16 | No activado / P3 | Alcance de campañas, consentimiento, baja, dedupe y límites aprobados | Dueño; las preferencias existentes no autorizan envíos |
| Recepción por correo / F17 | Aplazado explícitamente / P3 | Dominio/webhook/secretos aprobados y prueba del mismo caso | Dueño decidió mantener chat |
| Legal/fiscal / F20 | Revisión profesional pendiente | DPA, retención, derechos y operación real coherentes con textos; comprobantes fuera del alcance solicitado | Profesional y dueño; no se certifica cumplimiento |
| Capacidad/CWV reales | Medición pendiente / P2 | Perfil de carga, latencias, memoria, conexiones y datos de campo | Entorno representativo; no se garantiza 100.000 usuarios |

No hay autorización implícita para comprar planes, habilitar correo, lanzar campañas, exponer una demo por túnel o efectuar cargos para cerrar estas filas. Un bloqueo documentado no se presenta como una corrección aplicada.

## Prioridad después de autorizar una publicación

- **Primeras 24 horas:** revisar el diff/commit y compatibilidad de la migración aditiva; acordar respaldo/RPO/RTO y verificar configuración efectiva. No ejecutar este plan antes de autorización.
- **Primera semana:** CI del commit y comprobación visual final en entorno aislado; matriz sandbox cuando exista. Resolver cualquier regresión observada antes de liberar, sin compensarla con cargos reales.
- **Primer mes:** observación de conciliación/outbox, errores y conexiones; medición representativa de latencia/memoria y costo por uso; preparar copia externa cuando el dueño habilite el plan.
- **Próximos 90 días:** evaluar streaming de exportaciones, coordinación de jobs y funciones adicionales con métricas reales. Marketing, inbound y cambios de modelo comercial conservan su aprobación separada.

La preparación técnica local no demuestra que el sistema publicado haya cambiado ni permite recalificar de forma responsable toda producción de 0 a 100. El scorecard del diagnóstico original conserva su fecha y criterios. Rendimiento de campo, escalabilidad, cumplimiento, operación cloud y experiencia visual final permanecen **No evaluados** con la evidencia actual; no se les asigna una nota por pasar pruebas unitarias.

## Verificación visual restante: protocolo concreto

Para cada módulo del inventario: vacío, poblado y texto largo; búsqueda sin/con resultados; filtros y fechas abiertos; editor sin guardar; validación fallida conservando datos; menú, confirmación, cancelación y retorno. Separar app, landing y admin. No registrar pagos ni eliminar información real para probar botones.

En móvil: comprobar ancho horizontal, safe areas, teclado sobre formularios, foco visible y controles táctiles; distinguir mínimo de 24px/excepciones de accesibilidad del objetivo de diseño de 44px. En administración: casos automáticos, derivados, asignados, cerrados y reabiertos; conversaciones separadas de formularios. En soporte: el formulario de derivación reemplaza el historial, cierre vuelve a Inicio y el historial permanece en Mis conversaciones.

Los recorridos efectivamente observados el 30/11 se detallan en [verificación del 30/11](verificacion-local-20261130.md); no se extrapolan al resto. Los controles HTTP de 67 rutas tampoco comprueban superposición ni interacción de píxeles.

### Diagnóstico del acceso a Brave · 03/12

La herramienta detecta dos ventanas de Brave, pero el inventario de navegadores conectados está vacío e informa `Local browser access is unavailable for this chat`. Al seleccionar la ventana nativa, el control detiene la operación porque no puede determinar la URL con suficiente confianza para aplicar su política. No se vuelve a intentar el mismo control ni se usan CDP, automatización alternativa o cambios de seguridad para eludir esa detención.

Se consultó la [documentación oficial de conexión de navegadores](https://learn.chatgpt.com/docs/chrome-extension). La recuperación admitida consiste en comprobar la conexión de Brave por la extensión: Configuración de ChatGPT/Codex → Computer Use → Brave (More browsers si no aparece), completar el flujo si muestra Install y verificar que muestre Manage; después seleccionar Brave Browser mediante una mención. No se comprobó visualmente esa pantalla ni se afirma que falte la extensión: el hecho observado es que este chat no tiene una conexión disponible. No existe en las herramientas expuestas una operación para reconectar esa integración automáticamente.

Si la conexión sigue fallando, la documentación oficial indica comprobar perfil, reiniciar navegador/aplicación y probar un chat nuevo; esos pasos no se ejecutaron ni se garantiza que resuelvan este caso. Antes de reiniciar hay que preservar el trabajo y las sesiones del usuario. No se cerraron ventanas ni se modificaron preferencias o permisos del sistema. Se mantiene la revisión visual como bloqueada, sin sustituirla por un informe HTTP.

## Operación y monitoreo

`/api/health` consulta `SELECT 1`; ante error devuelve 503 sin datos sensibles. Un aviso 503 prueba un fallo de esa comprobación en ese momento, no identifica por sí solo si hubo agotamiento de pool, timeout, mantenimiento, problema de red o caída del proveedor. Correlacionar hora UTC, log `health.database` y registros Vercel/Railway antes de atribuir causa.

`/api/health/operaciones` requiere autorización y consulta estado operacional; el diagnóstico de proveedor puede hacer una consulta externa y no se usa en estas comprobaciones aisladas. No hacer públicos esos detalles. Revisar alertas por conciliación atrasada, webhook/outbox fallido, pagos en verificación y 500/latencia; no convertir un intento abandonado en churn de un cliente que pagaba.

Contabilidad administrativa: respetar bruto, devolución, cargo/neto informado y fecha de liberación del proveedor. Una estimación de comisión no reemplaza neto real. MRR/ARR son métricas normalizadas de recurrencia, no caja cobrada ni dinero ya acreditado. Las exclusiones de cuentas internas no alteran sus permisos ni pagos.

## Verificación final y evidencias

Entorno local: Windows, Node 24.19.0, npm 11.17.0, PostgreSQL portátil 16.16 en loopback y bases nuevas ficticias terminadas en `_test`; PGlite aislado en las demás suites. CI declara Node 22/PostgreSQL 16: no se afirma haber ejecutado ese pipeline remoto ni Linux. El proyecto no tiene un comando de lint configurado; TypeScript/build/pruebas no se presentan como un lint que no se ejecutó.

El bloque anterior terminó con 750 pruebas de aplicación en 110 archivos y 16 de despliegue aprobadas; [registro de stock](verificacion-stock-20261202.md). Las descargas JSON agregan nueve regresiones: lectura por lotes del espacio y de la cuenta, rechazo de archivo parcial, dos snapshots entre pools, tres roles de ruta y contenido de facturación según permiso.

| Verificación final del árbol local | Resultado y evidencia |
|---|---|
| Suite general `npm test`, base PostgreSQL nueva | **759 pruebas de aplicación aprobadas en 111 archivos, cero fallidas u omitidas; 16 pruebas de despliegue aprobadas**, `.data/releasehold-final-suite.log`. Duración Vitest: 932,06 s. Incluye 14 casos multipool; no sumarlos otra vez |
| Compilación optimizada y TypeScript | Correctos; `.data/releasehold-build-http.log`. Comprobación independiente de tipos correcta, `.data/download-permissions-typecheck.log` |
| Rutas autenticadas de la fixture | 26 respuestas correctas y sin caché pública; mismo log de build |
| Cobertura ampliada de rutas | 67 respuestas correctas, cero errores detectados por el verificador; `.data/releasehold-route-coverage.log`. Se superponen con las 26 anteriores: no son 93 pantallas distintas |
| Smoke público y autorización operacional | Correcto; `.data/releasehold-public-smoke.log` |
| Descargas JSON compiladas | Dos rutas con attachment, no-store, registros propios y rechazo anónimo; `.data/releasehold-json-http.log` |
| Permisos contra servidor compilado y otra base nueva | Cuatro respuestas correctas: dueño/invitado en las dos rutas, preservando datos compartidos y separando facturación; `.data/releasehold-roles-http.log` |
| Integridad del diff/documentación | `git diff --check` correcto, sólo avisos LF/CRLF; referencias Markdown locales comprobadas |

Las ejecuciones dirigidas no se suman a las 759 pruebas únicas. Los avisos de deprecación de `pg` permanecen visibles; no son pruebas fallidas ni una afirmación de compatibilidad con pg 9. No se ejecutó CI remoto, pago sandbox/real, envío de correo ni migración productiva. El acceso de navegador se volvió a comprobar el 03/12 y sigue no disponible; el resultado HTTP no cierra esa validación visual.

El 03/12 se reanudó la demo con el build ya verificado, sin recompilar ni modificar código productivo: base ficticia nueva y claves externas deshabilitadas. Las 26 lecturas autenticadas del arranque volvieron a pasar (`.data/dec03-demo-resume.log`). Acceso local auxiliar: `http://127.0.0.1:3123/app` y `/admin`; redirección únicamente a la fixture loopback 3122, sin tokens en URL. Esta reanudación no se presenta como una nueva suite ni como una página vista en navegador.

Las reproducciones previas del respaldo están en `.data/backup-json-before.log` y `.data/backup-json-snapshot-before.log`: fallos esperados antes de corregir, no resultados de aceptación. Las doce omisiones del comando filtrado previo son casos no seleccionados por `-t`, no verificaciones ejecutadas. Las evidencias `.data` son locales e ignoradas por Git; no contienen claves de proveedores y no se publican automáticamente.

## Plan de publicación y reversión

La migración `20261125000000_operation_receipts` es aditiva y debe existir antes del código que la usa. No se aplicó remotamente. Compilar no aplica migraciones. Conservar tabla/recibos al revertir aplicación; no borrar movimientos ni restaurar una base antigua sobre pagos nuevos.

Antes de una publicación autorizada: revisar diff/commit, respaldo/restauración acordados, migración aislada, CI del commit, configuración efectiva de Vercel y checklist de observación/rollback. Procedimiento completo: [despliegue controlado](despliegue-controlado-local-20261125.md). No publicar basándose únicamente en la frase «pasaron los tests».

## Actualización posterior: revisión visual retomada el 03/12

El bloqueo de acceso se superó mediante control nativo de una ventana nueva de Google Chrome, abierta con el mecanismo documentado del plugin Browser. El navegador integrado/conexión por extensión sigue sin estar disponible, pero ya existe acceso visual efectivo a la demo local. Las notas anteriores de bloqueo quedan como historial y no describen el estado actual.

La pasada visual local está cerrada con alcance y hallazgos en [revision-visual-local-20261203.md](revision-visual-local-20261203.md) y resultados actuales en [cierre-final-local-20261203.md](cierre-final-local-20261203.md). Incluye desplegables e interacción real, además de las pruebas HTTP anteriores. El defecto V04 del editor de tarjetas quedó corregido y probado. No se certifica cada combinación posible de uso ni se publica el árbol local.
