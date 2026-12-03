# Implementación local: integridad y dependencias

Rama `fix/integridad-local-20261124`, iniciada desde `f018d3d`. Registro iniciado el 25/11/2026, con continuaciones hasta el 02/12. Trabajo autorizado exclusivamente en local: sin push, merge, despliegue, migraciones de producción ni operaciones reales de pago. Estado consolidado: [cierre de auditoría local](cierre-auditoria-local-20261202.md); los resultados de cada bloque se conservan con su fecha.

## Bloque implementado

### F01 · Moneda histórica de presupuestos

`budgetFor` devuelve la moneda del presupuesto guardado y consulta gastos/pendientes en ella. La vista, detalle y editor la respetan aunque el perfil cambie. Se muestra aviso al diferir de la moneda principal. Guardar rechaza reinterpretación con otra moneda; la acción resuelve la moneda existente en servidor. Copiar conserva moneda de origen. La pantalla y acción de traslado resuelven moneda histórica sin confiar en un campo del navegador.

No se convierten valores ni modifican presupuestos existentes. No se agrega un segundo presupuesto por moneda/mes. Los nuevos sin copia usan moneda principal actual.

Verificación local por interfaz: perfil cambiado a USD, presupuesto sigue ARS500.000/gasto152.510/previsto50.000/margen297.490. Guardar y abrir detalle mantienen esos importes y moneda. Datos enteramente ficticios.

### F02 · Protección inicial de precisión BTC

El libro sigue con centésimos; no se hace una migración general de precisión. `assertMoneyPrecision` rechaza fracciones BTC no representables antes de persistir en alta de cuentas, movimientos/divisiones, pagos, transferencias, ajustes y edición del ledger; también alta/edición de recurrencias y límites de presupuesto.

Pruebas:0,001/0,00000001/1,001BTC no se guardan como saldo inicial;1,25 se conserva. Movimiento, ajuste y transferencia con fracciones no representables se rechazan y no crean asientos. La interfaz mostró el error y conservó las cuatro cuentas ficticias previas, sin crear una quinta con saldo0.

**Límite:** esto no ofrece soporte monetario completo de Bitcoin ni reconstruye datos anteriores. Las cantidades de posiciones en Inversiones tienen su propio campo de8decimales y su valor se expresa en moneda de valuación. Extender la protección a todos los módulos monetarios/importadores y evaluar una política integral por moneda sigue pendiente; no declarar F02 cerrado globalmente.

### F03 · Referencias de recurrencias

Crear exige cuenta propia, activa, misma moneda y tipo admisible. Categoría propia/activa y de ingreso o gasto correspondiente. Se prueban cuenta ajena/inexistente/moneda incompatible y categoría de tipo opuesto sin crear reglas; una regla válida sí se crea.

No hay limpieza automática de referencias antiguas. La edición de versiones conservaba validación de cuenta; revisar su política de categoría y referencias heredadas en siguiente bloque.

### F04 · Cupones y contratación

Antes de reservar checkout se bloquea la fila del cupón y se valida existencia, actividad, fecha, porcentaje y capacidad. Se cuentan usos confirmados más reservas creating/uncertain/pending/authorized/paused todavía no contabilizadas. Dos espacios compitiendo por último cupo sólo pueden crear una reserva/checkout en las pruebas locales.

Una vez aceptado un precio de acuerdo validado contra el proveedor, agotar/pausar el cupón no bloquea autorización ni registro del pago. El uso se contabiliza una sola vez por acuerdo. Contratos anteriores que excedan capacidad se honran y dejan audit `billing.coupon_honored`; no se cambia importe aceptado ni se cancela automáticamente al cliente.

Reserva se libera al cerrarse el acuerdo sin autorización; no se incorpora un vencimiento automático por antigüedad ni se cancela nada en MP. Reservas abandonadas pueden conservar cupo hasta cierre/reconciliación: política de expiración comercial/remota pendiente F18.

Verificación con API interceptada: checkout válido, cupón pausado/agregado uso intermedio, dos autorizaciones repetidas y pago; se registra una invoice aprobada y acceso correcto. No se ejecutó pago sandbox/real. Prueba simultánea local usa PGlite; PostgreSQL de múltiples pools sigue pendiente.

### F05 · Dependencia vulnerable

Override acotado a `@prisma/config → effect3.22.1`; Prisma y cliente permanecen7.10.1. Cambió un solo paquete instalado y su entrada de lockfile. No se adoptó Prisma8RC ni el downgrade de npm audit.

`npm audit --json`: cero vulnerabilidades declaradas tras actualización. `prisma generate` correcto. El override debe revisarse al actualizar Prisma y eliminarse cuando upstream incluya versión corregida.

Fuentes: [advisory Effect](https://github.com/advisories/GHSA-7589-6fvf-x4pw), [overrides de npm](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides). Cero avisos de npm no certifica ausencia de vulnerabilidades propias.

## Ayuda y compatibilidad

Se añadieron explicaciones compartidas para ayuda/chat sobre moneda original y limitación de precisión. Se conservaron los ajustes locales de textos de proyección del editor, ayuda, chatbot y guía encontrados en el árbol durante la validación. No se revirtieron cambios locales de otros trabajos. No cambió esquema ni se migraron datos.

## Evidencias y controles

- Pruebas de reproducción iniciales F01/F03 fallaron antes de corregir.
- Suite intermedia:595aprobadas,2omitidas. Dirigidas posteriores:79aprobadas y36de chat/experiencia aprobadas. No sumar ejecuciones como pruebas únicas.
- Build local optimizado y UI con fixtures completados antes del override. Un primer intento de fixture falló por ConnectionClosed de PGlite durante prerender; repetido aislado sin competir con suite, pasó. No atribuirlo a caída productiva.
- Smoke HTTP aislado: correcto en páginas públicas, redirecciones privadas y autorización operacional. Se utilizó DATABASE_URL ficticia explícita; el verificador genérico sin ese entorno no se toma como evidencia.
- Capturas locales: `.data/integridad-local/presupuesto-moneda-corregida.jpg` y `bitcoin-precision-rechazada.jpg`.
- Suite final tras override y textos actuales:598casos, **596aprobados,2omitidos,0fallidos**, salida0. Fuente `.data/integridad-final-suite.json`. Las omitidas requieren PostgreSQL con conexiones independientes; no se presentan como verificadas.
- `git diff --check` sin errores. No se realizaron commits, push ni despliegues.
- Build final con override: compilación, TypeScript y59páginas estáticas completadas; servidor local listo. Log `.data/integridad-final-build.log`. Smoke HTTP repetido con DB ficticia explícita: correcto, salida0.

## Pendientes al cierre del primer bloque

Política integral de precisión y otras mutaciones; categorías de versiones y datos heredados; prueba multipool PostgreSQL real aislada; aislamiento y gate de previews; backup offsite/restore; jobs/consultas/pools; mejoras UX/accesibilidad/velocidad medidas. Marketing/inbound permanecen aplazados y no se activan por este bloque. Configuraciones cloud, costos y publicación requieren autorización separada según restricción actual.

La auditoría original conserva su diagnóstico del commit base. Este documento registra progreso y riesgos residuales sin reescribir resultados históricos como si ya estuvieran publicados.

## Segundo bloque · Integridad de módulos e importaciones

Todo permanece en la misma rama local, sin migración ni acceso a datos productivos.

- **Precisión:** la protección BTC alcanza ahora objetivos y aportes, valuaciones y bienes, compras/ventas de inversiones, deudas, tarjetas, importaciones CSV y valores de Agro. Se valida el valor original antes de redondear. En Agro se revisan también bruto e impuesto derivados, para impedir que un cálculo BTC pierda precisión antes de llegar al libro. No cambia el redondeo habitual de monedas fiduciarias.
- **Importaciones:** `io.ts:previewImport` verifica cuenta propia/activa/tipo y muestra error por fila no representable. `applyImport` vuelve a validar dentro de la transacción; un lote manipulado no deja movimientos ni lote parcial. Esto no implica que toda vista previa con errores impida importar sus otras filas válidas: se conserva el flujo existente.
- **Recurrencias:** `recurring.ts:changeRuleFrom` valida la categoría efectiva cuando cambia categoría o dirección. No permite convertir un gasto en ingreso conservando una categoría de gasto; un rechazo conserva la versión original.
- **Deudas:** `debts.ts:createDebt` exige que la cuenta de desembolso esté activa, sea propia, admita dinero y tenga la misma moneda del préstamo. Antes se podía crear una deuda USD con desembolso numérico en cuenta ARS. La reproducción inicial falló y la prueba de regresión exige cero deudas y asientos al rechazarla.
- **Alta de inversiones:** `wealth.ts:createHolding/writeHoldingTrade` crea inversión y primera compra dentro de una misma transacción. Antes un fallo de cuenta/moneda dejaba la inversión vacía. La consulta de cotización permanece fuera de la transacción y está simulada en pruebas.
- **Ventas simultáneas:** `wealth.ts:holdingTrade` lee existencias después de bloquear el espacio, dentro de la misma transacción que registra la venta. La prueba local de dos ventas de 0,75 unidades sobre una tenencia de 1 deja una sola venta. La verificación PostgreSQL con pools independientes sigue pendiente.
- **Cantidad de inversiones:** se conservan ocho decimales; se rechaza una cantidad con mayor precisión en vez de truncarla. Los precios unitarios y las cotizaciones tienen precisión propia, no se tratan como importes de caja de dos decimales.

### Validación de este bloque

`tests/extended-money-integrity.test.ts` reproduce rechazos sin escrituras y consistencia en los módulos anteriores. La reproducción inicial tuvo nueve fallos antes de las correcciones. Regresión dirigida posterior: 53 pruebas aprobadas en cinco archivos, antes de añadir el caso de Agro. TypeScript posterior al cambio de Agro: correcto.

Los resultados siguientes no sustituyen la validación en sandbox de Mercado Pago ni la concurrencia multipool real.

- Suite ampliada: **609 casos: 607 aprobados, 2 omitidos, 0 fallidos**, salida 0. Fuente: `.data/integridad-ampliada-suite.json`; las omitidas siguen siendo las de PostgreSQL multipool.
- `npx tsc --noEmit`: salida 0, log `.data/integridad-ampliada-typecheck.log`.
- `git diff --check`: correcto. No se creó ningún commit ni se publicó esta rama.
- Build optimizado actualizado: compilación, TypeScript y generación de páginas completadas; servidor local listo en `http://127.0.0.1:3122`, con base ficticia nueva. Log `.data/integridad-ampliada-build.log`.
- Smoke HTTP sobre build actualizado, otra base ficticia explícita y credenciales externas deshabilitadas: salida 0; log `.data/integridad-ampliada-smoke.log`. Verifica disponibilidad, páginas públicas y restricciones de acceso, no un pago real ni todos los recorridos visuales.

### Riesgos que siguen abiertos

Al cierre del segundo bloque no se reconstruían importes históricos ni se incorporaba soporte monetario BTC de ocho decimales. Las operaciones de Agro de venta/stock/estimaciones todavía atravesaban varias transacciones: la protección de precisión evitaba esos rechazos parciales concretos, pero no demostraba recuperación atómica ante una caída entre escrituras. Esa revisión se aborda en el tercer bloque siguiente. Ninguna de estas verificaciones utiliza ni modifica registros reales.

## Tercer bloque · Atomicidad de Agro y deudas

### Diagnóstico reproducido antes de modificar

`tests/financial-atomicity.test.ts` comenzó con seis fallos confirmados, log `.data/atomicity-before.log`:

1. Dos pagos a cuenta de 75 sobre capital 100 podían aprobarse consultando el mismo saldo pendiente.
2. Dos cancelaciones totales simultáneas podían registrar dos egresos.
3. Un error al actualizar el estado de una deuda después del pago dejaba el egreso registrado.
4. Un fallo de stock al crear una venta dejaba ingreso, obligación y venta ya guardados.
5. Un fallo de stock al editar dejaba actualizado el cobro y el saldo, aunque la operación informara error.
6. Un fallo de stock al borrar dejaba la venta eliminada y el ingreso revertido.

Todos se reprodujeron sobre bases ficticias PGlite y fallos de consulta inyectados mediante extensiones Prisma. No se provocaron caídas ni operaciones en producción.

### Cambios

- `workspace-lock.ts:inTransaction/DataClient`: permite que una operación reutilice la transacción de quien la llamó. Si ya hay una, no abre ni confirma una transacción independiente; cualquier error se propaga a la operación completa.
- `ledger.ts:recordMovement/payObligation/reverseTransaction`: conservan sus transacciones y validaciones cuando se llaman por separado; también admiten el cliente transaccional para componer una venta de Agro completa.
- `grain.ts:createGrainSale/updateGrainSale/deleteGrainSale`: la lectura, el libro, la venta, el stock y el reemplazo/restauración de estimaciones se ejecutan bajo un mismo bloqueo y una misma transacción. Una falla posterior revierte las escrituras anteriores.
- `grain.ts:setGrainStock/deleteGrainStock`: usan el mismo bloqueo de espacio que las ventas para ordenar cambios manuales concurrentes.
- `recurring.ts:materializeOccurrence`: admite el cliente transaccional para que generar la estimación forme parte de la operación de Agro; no cambia la unicidad existente por regla/fecha.
- `debts.ts:cancelDebt/payDebtOnAccount/prepayDebt/refinanceDebt`: consultan capital, pagos y cuotas después de adquirir el bloqueo; escriben bajo esa misma transacción. El pago a cuenta rechaza deudas cerradas; cancelar total rechaza capital ya saldado.
- `debts.ts:updateDebt/deleteDebt`: buscan las referencias y pagos dentro del bloqueo para que editar o borrar no use una lista anterior a otro pago concurrente. Se mantiene la funcionalidad existente de borrar una deuda cargada por error y sus movimientos asociados.

No se altera el modelo de amortización, el precio de planes, Mercado Pago, las fechas de suscripción ni el esquema de datos. No cambian los controles visibles de la interfaz; las explicaciones existentes sobre registrar, corregir y borrar conservan su significado.

### Verificación y límites

La primera regresión dirigida aprobó 31 pruebas de seis archivos; después de ampliar a precisión y al fallo de estimación, 43 pruebas de siete archivos. Se añadieron además casos de dos anticipos simultáneos y doble borrado concurrente de venta. TypeScript: salida 0.

La concurrencia local usa un pool de una conexión: valida que las lecturas están dentro de la transacción, pero no demuestra el comportamiento multipool de PostgreSQL. Ese control sigue pendiente. Estas transacciones tampoco implementan una clave durable de idempotencia para distinguir dos pagos parciales legítimos de un mismo formulario reenviado: si ambos importes caben en el saldo, pueden ser dos pagos válidos. No se afirma haber resuelto ese caso distinto.

Las correcciones previenen nuevas inconsistencias; no reconstruyen datos históricos. Todo sigue en local, sin commits, push, despliegues ni operaciones financieras externas.

Resultado final de la suite de este bloque: **618 casos, 616 aprobados, 2 omitidos, 0 fallidos**, salida 0. Fuente `.data/atomicity-suite.json`. Incluye los nueve casos de atomicidad; no sumar las ejecuciones dirigidas como casos adicionales. Las dos omitidas requieren PostgreSQL con pools independientes. TypeScript y `git diff --check` correctos.

Build optimizado completado y servidor local reiniciado en `http://127.0.0.1:3122` con otra base ficticia: `.data/atomicity-build.log`. Smoke HTTP del build con base ficticia explícita: salida 0, `.data/atomicity-smoke.log`. No se ejecutó una nueva revisión visual exhaustiva en este bloque de cambios de servidor.

## Cuarto bloque · Formularios reenviados

### Diagnóstico

El bloqueo del tercer bloque evita exceder capital y leer datos anteriores a otra transacción, pero dos pagos de 25 sobre una deuda de 100 seguían siendo válidos aunque provinieran del mismo envío. El botón deshabilitado por sí solo no protege un reintento tras perder una respuesta.

Reproducción inicial: `tests/financial-retries.test.ts`, ocho fallos y dos controles aprobados antes de corregir (`.data/retries-before.log`). Se reprodujeron pagos, anticipos, cancelación y alta de ventas duplicados. No hubo acceso ni cargos en Mercado Pago.

### Diseño y alcance

- Nueva tabla `OperationReceipt`, clave primaria `(workspaceId, key)`: guarda tipo de operación, SHA-256 del contenido normalizado, resultado mínimo y fecha. No guarda el formulario ni credenciales. No tiene un vencimiento automático que convierta un reintento antiguo en un pago nuevo.
- `operation-receipts.ts:beginOperation/finishOperation`: consulta y escribe el comprobante en la misma transacción y bajo el mismo bloqueo que el movimiento. Igual clave y contenido recuperan el resultado; la misma clave con contenido o tipo distinto se rechaza. Si guardar el comprobante falla, tampoco se confirma el pago.
- Servicios protegidos: `payDebtOnAccount`, `cancelDebt`, `prepayDebt` y `createGrainSale`. Se normalizan importes equivalentes (25 y 25,00) para reconocer el mismo envío. Los anticipos recuperan el resultado original, sin volver a rearmar las cuotas. Una venta eliminada no se recrea por repetir su solicitud anterior.
- `ActionForm` incorpora un modo optativo `idempotent`, usado sólo por esos formularios. Genera un UUID por envío lógico, conserva el identificador al reintentar el mismo contenido después de un error y lo renueva tras un éxito o al cambiar el contenido. Un bloqueo local inmediato evita encolar dos envíos durante el mismo guardado. El resto de formularios mantiene su comportamiento.
- Las cuatro acciones de servidor exigen identificador válido: una pantalla antigua sin ese campo pide actualizar sin registrar movimientos. Las llamadas internas antiguas de los servicios siguen siendo compatibles sin identificador; no se afirma que estén protegidas frente a reenvíos si no lo suministran.
- Eliminación: los comprobantes desaparecen al eliminar el espacio por cascada. `admin-accounts.ts:deleteAccount` también los elimina cuando conserva un espacio archivado sólo para el ledger de facturación empresarial.

### Migración y publicación

`prisma/migrations/20261125000000_operation_receipts/migration.sql` sólo añade una tabla y su relación; no reescribe datos existentes. Se ejecuta únicamente por el helper de pruebas en bases ficticias. `prisma generate` se ejecutó sin migrar ninguna base configurada.

Para una publicación futura autorizada: respaldo y prueba de restauración, migración antes del código que usa recibos, prueba de pago contable ficticio y reintento en staging. El código anterior tolera la tabla adicional. Para revertir el código se conserva la tabla y sus comprobantes; no hace falta borrarlos ni revertir movimientos financieros. No publicar el código nuevo si la migración no terminó correctamente.

### Límites

El identificador representa un envío, no una similitud de importes: dos pagos intencionales iguales con claves diferentes deben seguir permitidos. Recargar/cerrar la pestaña pierde el identificador del formulario; un nuevo envío después de eso es una nueva intención. No se promete deduplicación universal por monto/fecha, que bloquearía operaciones legítimas. Los controles multipool de PostgreSQL siguen pendientes. Este bloque no modifica contratación ni cobros de suscripciones de Mercado Pago.

No cambia ninguna función visible ni el significado de los textos de ayuda: registrar una deuda es contabilidad de la persona, no ordenar una transferencia bancaria. La protección es interna y no añade pasos a la interfaz.

### Verificaciones de código y base ficticia

- `prisma generate`: correcto; sin `migrate deploy` ni conexión a la base configurada de producción.
- TypeScript: salida 0 (`.data/retries-typecheck.log`).
- Suite completa: **630 casos: 628 aprobados, 2 omitidos, 0 fallidos**, salida 0 (`.data/retries-suite.json`). Incluye doce casos de reintentos/rollback/aislamiento y las regresiones de cuentas, suscripciones y privacidad. Las dos omitidas siguen requiriendo PostgreSQL independiente.
- La prueba de borrado de espacio confirma eliminación por cascada de los comprobantes. La suite existente de eliminación de cuenta/facturación retenida también pasó.
- `git diff --check` correcto. No se realizaron commits ni publicaciones.

### Build y prueba de interfaz del cuarto bloque

Build optimizado correcto con las migraciones aplicadas sólo en la nueva base ficticia del fixture (`.data/retries-build.log`). Servidor local disponible en `http://127.0.0.1:3122`.

Prueba por navegador sobre «Pago a cuenta demo»: capital inicial $12.000, doble clic en Registrar pago por $100 → $11.900, un único pago; nuevo clic intencional después del éxito por otros $100 → $11.800. Confirma que el bloqueo inmediato y la renovación de clave tras éxito funcionan en el formulario compilado. No se simuló pérdida de red en el navegador; los reintentos con la misma clave y los errores posteriores al movimiento están cubiertos por las pruebas de servicio.

Captura con datos ficticios: `.data/retries-local/pagos-formulario-verificado.jpg`. No se utilizaron cuentas ni servicios externos. La prueba no certifica todos los formularios, dispositivos ni navegadores.

Smoke HTTP posterior al build: salida 0, páginas públicas/redirecciones privadas/autorización operacional correctas (`.data/retries-smoke.log`), con otra base ficticia explícita y servicios externos deshabilitados. La tabla no se migró en producción y esta rama no se publicó.

## Quinto bloque · Correcciones de pagos y acceso móvil

### Diagnóstico de deudas

`tests/debt-payment-corrections.test.ts` reprodujo once fallos antes de modificar (`.data/debt-corrections-before.log`): el pago anulado seguía reduciendo capital; borrar/editar el pago final dejaba la deuda en PAID; editar las notas borraba el marcador interno `debt:id`; corregir la última cuota reabría el pendiente, pero no la deuda; aumentar un pago podía superar capital; los anticipos y cancelaciones podían alterarse aisladamente sin restaurar sus condiciones. Son errores contables de la aplicación, no instrucciones bancarias ni cargos de Mercado Pago.

### Correcciones

- `debt-payment-state.ts:manualDebtPaid`: calcula pagos netos vigentes mediante agregación por dirección, excluyendo originales anulados y reversas. También reconoce una reversa antigua que no guardó el marcador de deuda.
- `debtForPayment/refreshManualDebt`: busca la deuda dentro del espacio y recalcula su estado después de una corrección. No modifica deudas de otros espacios ni reactiva una cancelación total.
- `ledger.ts:refreshStatus`: centraliza la sincronización de estado de deudas con cuotas. Anular o reducir el pago final vuelve a abrir el pendiente y la deuda; completar los pendientes vuelve a marcarla pagada.
- `updateMovement/deleteMovement`: lectura, validaciones y escritura se ejecutan bajo el mismo bloqueo/transacción. El importe corregido de un pago a cuenta no puede superar el capital total con los demás pagos vigentes. El marcador interno de deuda se conserva al editar texto.
- `reverseTransaction`: conserva la trazabilidad del pago y actualiza el estado de la deuda sin recontar el original.
- `movimientos/[id]/page.tsx`: enlace a la deuda vinculada y explicación de la actualización del capital. No presenta el identificador interno como una nota editable.
- Ayuda y chatbot comparten una explicación nueva en `product-help.ts` para corregir cuotas/pagos a cuenta y distinguir anticipos/cancelación.

### Protección de operaciones estructuradas y límite funcional

Un anticipo con nuevo cronograma y una cancelación total no pueden corregirse borrando sólo el egreso: el cronograma o el cierre quedarían aplicados. Se bloquea esa modificación parcial en el servicio y la ficha de Movimiento explica el motivo y enlaza la deuda. Esto restringe una operación anteriormente insegura; no se afirma haber implementado un deshacer integral de anticipos/refinanciaciones/cancelación.

La eliminación completa de una deuda cargada por error sigue disponible con su confirmación e historial de consecuencias. No se recomienda borrar una deuda real sólo para resolver una corrección aislada: una herramienta específica para revertir condiciones preservando el historial requiere diseño y pruebas adicionales. Las deudas ya inconsistentes no se reparan masivamente; no se reconstruyen marcadores perdidos ni cronogramas históricos sin evidencia.

### F13 · Navegación pública en celular

`public-nav.tsx` y `landing.css`: menú para los anchos en que se ocultan las secciones de escritorio (hasta 900px), con ingreso, registro o acceso a la cuenta según sesión, y todas las secciones públicas. En celulares chicos se conservan logo completo, cambio de tema y botón de menú, con objetivos táctiles de 44px. Se cierra al elegir un enlace, tocar fuera o pulsar Escape; Escape devuelve el foco al botón. Escritorio conserva sus enlaces y acciones.

No cambia el flujo de pago ni la selección del ciclo del plan. La guía y el chatbot no requieren una indicación nueva para abrir el menú público.

### Verificación del quinto bloque

La primera regresión dirigida aprobó 58 pruebas de seis archivos. Se añadieron dos casos más para anular el pago final e interpretar una reversa histórica sin notas.

- Suite completa: **643 casos, 641 aprobados, 2 omitidos, 0 fallidos**, salida 0 (`.data/corrections-ux-suite.json`). Las dos omitidas siguen requiriendo PostgreSQL independiente.
- TypeScript correcto, salida 0 (`.data/corrections-ux-typecheck.log`).
- Build optimizado correcto y servidor local reiniciado con datos ficticios (`.data/corrections-ux-build.log`).
- UI: deuda ficticia de 12.000 pagada por completo; editar el movimiento a 10.000 devuelve 2.000 de capital pendiente y habilita nuevamente el registro de pagos. No se borró ni movió dinero real. Captura: `.data/corrections-ux-local/deuda-reactivada.jpg`.
- Menú público sin sesión probado a 375×812 y 320×740: wordmark completo, sin desborde horizontal (documento/clientWidth 360/360 y 305/305, scrollbar de escritorio excluida); separación logo/controles 55,3px y 8px respectivamente. Los siete enlaces del menú miden 44px de alto a 375px. Capturas: `menu-movil-375.jpg`, `menu-movil-320.jpg` en la misma carpeta.
- Escape cierra y devuelve foco al botón; tocar fuera cierra; Ingresar desde el menú abre `/ingresar`. A 1280px las secciones y acciones de escritorio están visibles y el botón móvil oculto. Se restableció el viewport y se dejó la cuenta ficticia abierta en la app.
- Smoke HTTP sobre otra base ficticia explícita: correcto, salida 0 (`.data/corrections-ux-smoke.log`).
- `git diff --check` correcto. No se hicieron commits, push, despliegues, cobros ni cambios productivos.

No se ejecutó una prueba de usabilidad con clientes, lector de pantalla ni dispositivos físicos. Las capturas y medidas de navegador no se presentan como una auditoría visual completa de toda la aplicación.

## Sexto bloque · F06, despliegues y migraciones

Se detectó que `vercel-build` aplicaba migraciones antes de compilar y que la lista de ramas bloqueadas no protegía una rama nueva. `scripts/deployment-policy.mjs`, `ignore-vercel-build.mjs` y `vercel-build.mjs` introducen una política general y un segundo control para builds forzados. `vercel.json` declara ambos comandos; no se cambiaron región, schedules ni secretos.

El build ya no ejecuta `migrate deploy`: consulta `migrate status` y sólo genera/compila si la historia está correcta. Aplicar la migración es un paso separado del release aprobado. Preview/desarrollo/contexto ausente se bloquean; las ramas Git productivas deben ser `main`. La limitación y el recorrido manual sin referencia Git están descritos en `docs/despliegue-controlado-local-20261125.md`.

Verificación inicial: 16 pruebas del control y de los códigos reales del comando de omisión, más tres pruebas del CLI real con PostgreSQL PGlite ficticio. Historial completo: aceptado, sin modificar canario/historia/recibos. Historial incompleto: detectado, sin aplicarlo. El ejecutable de preview se detiene antes de Prisma/Next. TypeScript y comprobación sintáctica correctos.

No se ejecutó un deploy, migración remota ni cambio en la plataforma. F06 queda corregido en la preparación local del repositorio, con verificación de configuración/aislamiento real del proveedor todavía pendiente. El runbook citado contiene el checklist y la reversión; no es una autorización para aplicarlos.

## Estado actual de los pendientes

Los estados siguientes se refieren al árbol local; nada de esta rama está publicado.

| Área | Estado y qué falta |
|---|---|
| F01 / moneda de presupuestos | Corregido y verificado en local. |
| F02 / precisión | Protección de importes BTC no representables en los módulos revisados. Soporte monetario completo de ocho decimales y reparación histórica pendientes. |
| F03 / recurrencias | Creación y edición validan referencias y tipo de categoría. Sin limpieza masiva de datos heredados. |
| F04 / cupones | Reserva y contrato aceptado protegidos en local con proveedor simulado. Sin cobro real/sandbox nuevo. |
| F05 / dependencia | Override de effect conservado y cross-spawn actualizado a 7.1.2 por el aviso incorporado el 01/12. Audit del 02/12 sin avisos tras corregir; ver registro de esa fecha. |
| F06 / despliegues | Control local implementado. Confirmar rama/variables/comandos efectivos y aislamiento de recursos del proveedor antes de publicar. |
| F07 / recuperación | Restauración local real y verificación de contenido completadas (59 tablas, 1.072 filas ficticias). Backup externo/retención/PITR pendientes; el dueño aplazó planes cloud. |
| F08 / housekeeping | Recurrencias por lotes, cierres transaccionales y agrupación del mismo proceso implementados. Vigencia por día local y contexto común previo a las lecturas de las 35 pantallas incorporados. Coordinación entre instancias, medición del costo del historial y job seguro pendientes. No quitar fallback sin comprobar scheduler. |
| F09 / consultas y memoria | Pagos manuales, categorías, eventos mensuales y conteos de altas/embudo/retención agregados en SQL y probados. Overview y exportaciones se leen por lotes; gastos empresariales agregados por mes y detalle paginado. Descargas JSON de espacio/cuenta con snapshot y lotes, y permiso de facturación del dueño. Los archivos finales e historiales anidados aún requieren medición de memoria adicional. |
| F10 / conexiones y región | DB_POOL_MAX validado; presupuesto real de conexiones/pooler/región pendiente de inspección del proveedor y prueba de carga aislada. |
| F11 / CSP pública | Ensayo opcional PUBLIC_CSP_OBSERVE implementado, sólo consola y sin bloqueo/recolección. Política estricta compatible con hidratación/caché todavía pendiente de medición; no se confirmó una explotación XSS. |
| F12 / multipool | Catorce pruebas reales locales multipool aprobadas en el cierre, incluidas ventas/anulaciones de cereal, tenencias, anticipos y snapshots de CSV y de las dos descargas JSON. Ver `cierre-auditoria-local-20261202.md`. CI está configurado con PostgreSQL independiente; falta ejecutar allí el commit final aprobado. |
| F13 / ingreso móvil | Menú implementado y verificado a 320/375px; escritorio comprobado a 1280px. |
| F14–F15 / UX y táctil | Revisados movimiento/deuda y menú público; resto de pantallas, desplegables, teclado, lector y prueba con clientes pendientes. No declarar auditoría visual completa. |
| F16 / marketing | No se activó por este trabajo. Necesita alcance aprobado, consentimiento, baja y controles de envío; no confundir con transaccionales. |
| F17 / recepción por correo | Aplazado por decisión expresa del dueño; respuestas siguen en el chat. |
| F18 / checkout abandonado | Solicitud sin completar diferenciada de pago en verificación; contexto común de contrato vigente/historial en landing, API, Mi plan y contratación. Pagos en proceso sin acuerdo local también bloquean otro alta. Ayuda/chat actualizados; sin baja automática por antigüedad. |
| F19 / rendimiento público | CSS de acceso separado: 31.084 bytes sin comprimir menos en landing. Lecturas geométricas agrupadas y texto principal móvil sin espera de entrada. Mediciones anteriores registradas; repetir Lighthouse posterior y CWV reales pendiente por bloqueo del navegador. |
| F20 / legal y privacidad | Revisión profesional y validación operativa/DPA/retención pendientes. Sin afirmación de cumplimiento certificado. |
| F21 / mensajes comerciales | Comparación corregida: capacidades bancarias variables y cálculos con datos cargados/importados. Revisión visual final pendiente; sin testimonios ni promesas inventadas. |
| Nuevos: integridad Agro/inversiones/deudas | Transacciones, correcciones simples y pruebas con PostgreSQL multipool real completadas; ver registros del 02/12. Stock y precisión no representable protegidos; sin reconstrucción histórica. |
| Nuevos: reenvíos | Doce pruebas de recibos/reintentos más prueba UI de doble clic. Sólo los servicios/formularios indicados están protegidos; no deduplicar montos iguales universalmente. |
| Nuevos: deshacer condiciones | Revertir integralmente anticipo/refinanciación/cancelación preservando cronograma e historial requiere diseño específico; la modificación parcial insegura se bloquea. |
| Históricos | No se reconstruyen vínculos perdidos ni estados/cronogramas antiguos por suposición. Una reparación debe presentar evidencia y alcance concretos. |
| Publicación | No autorizada todavía. Revisión del diff, respaldo/restore, migración aprobada y verificación del commit antes de GitHub/producción. |

## Séptimo bloque · Inserción de recurrencias por lotes

Continuación local revisada el 30/11/2026. La prueba inicial de `tests/recurring-batches.test.ts` confirmó 1.000 llamadas a `obligation.createMany` para 1.000 reglas mensuales y 2.000 pendientes, frente al máximo esperado de cuatro lotes (`.data/recurring-batches-before.log`). No era un error de importes sino trabajo repetido por regla.

`recurring.ts:materialize` ahora acumula hasta 500 filas y guarda cada lote dentro de la misma transacción y bloqueo existentes. Conserva `skipDuplicates`, fecha teórica, fecha ajustada por fin de semana, moneda, categoría, importes y aumentos. El buffer de inserción no crece con el total de filas; no se afirma que todo el proceso use memoria constante, porque aún carga las reglas y calcula sus ocurrencias.

La prueba revisa los 2.000 pendientes y su total de 200.000, confirma cuatro llamadas como máximo, conserva una ocurrencia cancelada y vuelve a generar cero filas al repetir. Otra prueba fuerza un fallo en el segundo lote de una generación de 501 filas: no queda ninguna fila parcial y el reintento posterior genera las 501.

Regresión dirigida: 18 pruebas aprobadas en cuatro archivos antes de añadir el caso de fallo. Suite completa posterior (`.data/recurring-final-suite.log`): **646 pruebas de aplicación aprobadas, 2 omitidas, 0 fallidas; más 16 pruebas de despliegue aprobadas**. TypeScript correcto (`.data/recurring-batches-typecheck.log`). No sumar las ejecuciones dirigidas como casos únicos nuevos.

No se trasladó trabajo a `after`, no se retiró la generación antes de mostrar los datos y no se presupone que el scheduler productivo esté operativo. La coordinación de mantenimientos simultáneos y el costo de cierres de tarjeta siguen abiertos. La reducción medida es de llamadas de inserción en un fixture local; no es una medición de LCP, p95 productivo ni velocidad general de todas las pantallas.

El sexto bloque también quedó incluido en el comando completo de CI local: `.data/local-ci-final.log` registra 644 pruebas de aplicación aprobadas, dos omitidas y las 16 del guard aprobadas, antes de las dos pruebas adicionales de este séptimo bloque. Todo permanece en la rama local, sin publicación ni migración remota.

## Octavo bloque · Agregación del informe por categorías

Revisión local del 30/11/2026. `io.ts:categoryReport` cargaba cada movimiento seleccionado para sumarlo en JavaScript. La reproducción de `tests/category-report-scale.test.ts` confirmó 4.006 filas individuales transferidas al cálculo del informe en el fixture; el control de importes y filtros ya daba el valor correcto (`.data/category-report-before.log`: una prueba fallida por lectura individual y un control aprobado).

La consulta ahora usa `groupBy` por período económico, tipo, dirección y categoría, con `_sum.amount` en PostgreSQL. El armado de categorías padre, los cálculos Decimal y la salida del informe mantienen su formato. No se cambian filtros, permisos ni se truncan movimientos para acelerar el resumen.

La prueba posterior comprueba cero filas individuales cargadas y menos de 20 grupos en ese mismo conjunto. Conserva ingreso neto 1.000, gasto 4.073,99, subcategoría agrupada bajo su padre 4.038,99, pagos de deuda 25 y sin categoría 10. Incluye reversas de gasto e ingreso, transferencias excluidas y límites por moneda, cuenta, espacio y período; para la cuenta de otro espacio el informe queda vacío. La regresión dirigida de informe, PDF, Excel y experiencia aprobó 32 pruebas en tres archivos. TypeScript correcto (`.data/category-report-typecheck.log`).

Es una reducción de registros transferidos al proceso del informe, no una medición de RAM/p95 productivo ni de Core Web Vitals. El listado completo para exportación, métricas administrativas y eventos/gastos empresariales de varios meses siguen pendientes de optimización separada; la lista de invoices ya tenía paginación de 50 y no se modificó. No se cambió la comisión ni la acreditación de Mercado Pago.

Verificación final del octavo bloque: `npm test` terminó con salida 0, **648 pruebas de aplicación aprobadas, dos omitidas y cero fallidas**, más **16 pruebas del control de despliegue aprobadas** (`.data/category-report-final-suite.log`). Las dos omitidas requieren PostgreSQL independiente; no se sustituyó esa comprobación por PGlite ni se afirmó haber ejecutado CI remoto.

La compilación optimizada con base ficticia terminó correctamente (`.data/category-report-current-build.log`). El smoke HTTP aislado también terminó con salida 0 (`.data/category-report-current-smoke.log`). Se reinició el servidor de demostración en `http://127.0.0.1:3122`, con datos sintéticos nuevos y servicios externos deshabilitados. Las pruebas de servicio son evidencia del cálculo y de las consultas; no se presenta esta verificación como un nuevo recorrido visual exhaustivo.

`git diff --check` correcto. No se activaron servicios externos, no se aplicaron migraciones remotas y no se hicieron commits, push ni despliegues. Los pendientes de F08/F09 y del resto de la auditoría siguen detallados arriba; estos dos cambios no cierran la auditoría integral.

## Noveno bloque · Integridad del cierre de tarjetas

Diagnóstico del 30/11/2026: `cards.ts:closeStatements` guardaba cargos fijos e intereses antes de la transacción que creaba el resumen. También calculaba el capital pendiente antes de bloquear el espacio. En `tests/card-closing-integrity.test.ts`, inyectar un error al crear `cardStatement` dejaba un cargo o un interés registrado sin el nuevo resumen. Dos cierres simultáneos provocaron una violación de la clave única del cargo fijo. Los tres fallos están reproducidos en `.data/card-closing-before.log`, después de corregir la fecha faltante del fixture inicial.

Cada ciclo ahora abre su propia transacción, toma el bloqueo del espacio y relee tarjeta, resúmenes, consumos y pagos parciales antes de calcular. Si ya existe el cierre o la tarjeta está inactiva, no vuelve a escribir. Cargos, intereses, cancelación del pendiente trasladado, nuevo pendiente y resumen se confirman juntos. Se conserva el límite de ciclos y la fórmula de importes; no se introduce una transacción grande para todo el historial o todas las tarjetas. `loadCard`, `cardTxs` y `statementAmount` aceptan el cliente transaccional sin forzar casts.

La regresión dirigida inicial aprobó 46 pruebas de cuatro archivos: cierres, tarjetas, módulos y presupuestos. Se añadió luego una cuarta prueba de cierre para dos llamadas que trasladan simultáneamente el mismo saldo parcial: sólo un resumen de 7.230, con capital trasladado 6.300 e interés 630. Los importes son ficticios. TypeScript correcto (`.data/card-closing-typecheck.log`).

Se añadió una prueba con dos pools independientes a `tests/postgres-concurrency.test.ts`, usando sólo la base local de pruebas ya protegida por el archivo. Su ejecución queda pendiente del entorno PostgreSQL independiente: PGlite con un pool de una conexión no demuestra bloqueo entre procesos. Esta corrección es del registro personal de tarjetas del usuario; no hace cobros ni modifica contratos de Mercado Pago.

La preparación global de datos del layout sigue esperando sus operaciones antes de servir la pantalla. No se trasladó a segundo plano ni se dio por configurado un scheduler. Siguen pendientes la coordinación global de mantenimientos, medir el costo del historial y revisar las demás escrituras de tarjetas; no se promete serialización universal de todo el módulo ni reparación automática de datos históricos.

Verificación general del bloque: **652 pruebas de aplicación aprobadas, tres omitidas, cero fallidas; 16 pruebas de despliegue aprobadas**, salida 0 (`.data/card-closing-final-suite.log`). Las omitidas son los tres casos de pools PostgreSQL independientes, no fallos ocultos. La ejecución conserva avisos de deprecación de `pg` por consultas concurrentes sobre un cliente; no impidieron las pruebas con la versión instalada. No se actualizó a pg 9 ni se da esa compatibilidad por comprobada.

Build optimizado y arranque correctos (`.data/card-closing-build.log`); smoke HTTP aislado correcto, salida 0 (`.data/card-closing-smoke.log`). Servidor local disponible en `http://127.0.0.1:3122` con base nueva de demostración y servicios externos deshabilitados. `git diff --check` correcto. Este bloque no introduce migraciones ni requiere textos nuevos de ayuda: conserva las acciones y los cálculos visibles. No se hicieron commits, push, despliegues ni operaciones reales sobre clientes o pagos.

## Décimo bloque · Coordinación local y fecha del mantenimiento

Diagnóstico del 30/11/2026: el layout decidía con `workspace.housekeptAt` leído durante la autenticación. Varias navegaciones podían decidir a la vez que hacía falta generar pendientes y repetir el proceso entero, aunque cada escritura tuviera su propia protección. Además, comparaba un instante real con la medianoche UTC que representa el día de calendario local: en Argentina, por ejemplo, una preparación a las 23:55 podía considerarse vigente a las 00:05 del día siguiente hasta que vencieran los quince minutos.

Se extrajo la secuencia existente a `src/server/workspace-preparation.ts` y se reprodujeron ambos problemas antes de corregirla: cinco llamadas simultáneas hicieron cinco generaciones; el control de cambio de día argentino no pidió la preparación nueva (`.data/workspace-preparation-before.log`: dos pruebas fallidas y tres aprobadas). Es un fixture de servidor, no una medición de navegadores ni tráfico real.

`prepareWorkspace` agrupa el trabajo en curso por cliente de base y espacio dentro del proceso. Las llamadas esperan; después releen la marca persistida, zona horaria y módulos. No se conserva un resultado o información financiera en una caché permanente. Se mantiene el intervalo de quince minutos, con comparación de ambos instantes en la zona del espacio. El layout sigue esperando la preparación: no se usa `after` ni se sirve la pantalla deliberadamente con datos aún pendientes.

La marca se escribe sólo si terminaron recurrencias, cierres y la corrección Agro que corresponda. Guarda el instante de inicio para no dar por preparado un día al que se llegó durante el trabajo; una actualización condicional impide reemplazar una marca posterior de otra instancia. Un error se propaga a quienes esperan, libera el trabajo en memoria y permite reintentar. Las etapas ya confirmadas se conservan; la idempotencia de sus servicios permite completarlas sin duplicarlas. No se introduce una transacción gigante ni una migración nueva.

La regresión dirigida de preparación, cierres, recurrencias por lotes y Agro aprobó 18 pruebas de cuatro archivos. Después se completaron ocho pruebas específicas de preparación: cinco navegaciones/una generación, relectura de la marca cambiada, cambio de día argentino y japonés, caducidad exacta a quince minutos, error y reintento, cruce de medianoche durante el trabajo, espacios distintos y marca posterior simulada. TypeScript correcto (`.data/workspace-preparation-typecheck.log`); pruebas específicas correctas (`.data/workspace-preparation-complete.log`). No sumar ejecuciones dirigidas como casos únicos.

Límite explícito: este agrupamiento no es una exclusión distribuida entre procesos, réplicas o funciones de Vercel. Dos instancias aún pueden iniciar un mantenimiento simultáneo; las transacciones, bloqueos y claves únicas de los servicios protegen sus escrituras, con la prueba multipool real de tarjetas todavía pendiente. Esperar en el layout tampoco prueba por sí solo el orden de todas las lecturas de páginas hijas durante el render paralelo; esa comprobación de integración sigue abierta. El control distribuido, un scheduler probado, la medición de carga y la revisión de las demás escrituras siguen pendientes. No se modificaron cron, configuración productiva, ayuda o mensajes de planes: el flujo visible del producto se conserva.

Regresión general posterior: **660 pruebas de aplicación aprobadas, tres omitidas, cero fallidas; 16 pruebas de despliegue aprobadas**, salida 0 (`.data/workspace-preparation-final-suite.log`). Las tres omitidas siguen siendo las de PostgreSQL con pools independientes. Se mantienen los avisos de deprecación de `pg` documentados en el noveno bloque. No se ejecutó CI remoto ni se publicó esta rama.

Compilación optimizada y arranque correctos (`.data/workspace-preparation-build.log`), smoke HTTP aislado correcto con salida 0 (`.data/workspace-preparation-smoke.log`) y `git diff --check` correcto. Se dejó el servidor en `http://127.0.0.1:3122` con base ficticia nueva y servicios externos deshabilitados. No se hicieron commits, push, migraciones remotas, cobros ni despliegues.

## Undécimo bloque · Preparación antes de las lecturas de las páginas

Diagnóstico del 30/11/2026: `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md` confirma que layouts y páginas se renderizan en paralelo. Las páginas llamaban a `requireWorkspace` y consultaban el libro; el mantenimiento sólo estaba en el layout. Esperar allí no imponía una barrera antes de las consultas de cada página. Una reproducción con dos consumidores paralelos y una generación detenida mediante una compuerta detectó que la lectura terminaba primero (`.data/app-context-before.log`). No se atribuye este fixture a una medición de producción.

`src/lib/auth/app-context.ts:requireAppContext` conserva `requireWorkspace` como autoridad de sesión, introducción y espacio compartido; carga ajustes/rol del panel y espera `prepareWorkspace` antes de devolver el contexto de lectura. Usa `cache` de React para el render del pedido, no una caché global de datos de usuarios. Conserva el comportamiento de mantenimiento: clientes normales no inician preparación y el layout muestra su pantalla; miembros del panel mantienen el acceso que ya tenían. No se afirma que mantenimiento detenga todas las consultas internas de páginas hijas.

El layout y las **35 páginas** que llamaban a `requireWorkspace` dentro de `src/app/app/**/page.tsx` ahora usan este contexto. Incluye inicio, pendientes y detalle, movimientos, cuentas, revisión, calendario, tarjetas, deudas, presupuestos, flujo, objetivos, patrimonio, inversiones, Agro, búsqueda, informes, configuración, ayuda e importación. La página `contratar` conserva `requireOwner` y el flujo de checkout. No se modificaron autorizadores de mutación, server actions, API, exportaciones ni escrituras por este reemplazo. Los cambios de páginas son importación y llamada, conservando el cuerpo de sus cálculos y formularios.

Pruebas en `tests/app-prepared-context.test.ts`: una lectura de pendientes espera la generación; no se consultan ajustes ni se prepara sin autenticación; mantenimiento no inicia preparación para un cliente; el equipo conserva su rol de espacio VIEWER y plan FREE sin elevar permisos; un error de preparación impide la lectura financiera siguiente. Se usa base ficticia real para las consultas; la sesión está simulada en esta prueba y no sustituye un login real del framework. Las pruebas previas de búsqueda y experiencia usan el nuevo punto de entrada simulado, conservando el mock de sesión necesario para ProGate.

Regresión dirigida de contexto, búsqueda, UX y preparación: **22 pruebas aprobadas en cuatro archivos** (`.data/app-context-targeted.log`). TypeScript correcto (`.data/app-context-typecheck.log`). Regresión general: **665 pruebas de aplicación aprobadas, tres omitidas, cero fallidas; 16 pruebas de despliegue aprobadas**, salida 0 (`.data/app-context-final-suite.log`). Las omitidas requieren pools PostgreSQL independientes; no se ejecutaron por inferencia ni se sustituyeron por la compuerta del fixture.

Compilación optimizada y arranque correctos. El runner local ignorado `.data/qa-prepared-context.mts` inició una base ficticia nueva y una sesión sintética cuyo token no se imprime. Se eliminaron exclusivamente los pendientes de una regla del fixture antes de iniciar el servidor. La primera respuesta autenticada de `/app/proximos` ya contiene `Servicio de prueba` como pendiente materializado, con enlace de corrección, no sólo como estimación. Luego se obtuvieron **23 respuestas autenticadas HTTP 200**, con `no-store` y sin los marcadores de error de render comprobados, en inicio, próximos, presupuestos, flujo, informes, revisión, cuentas y detalle, deudas y detalle, recurrentes, tarjetas, objetivos, inversiones, patrimonio, calendario, movimientos y alta, búsqueda, configuración general/funciones/plan y ayuda (`.data/app-context-build-http.log`). La cotización usada es ficticia y reciente para evitar llamar al proveedor durante ese recorrido.

Esta comprobación HTTP ejecuta Next compilado y la lectura de sesión en su base de pruebas. No prueba el formulario de ingreso, píxeles, teclado, desplegables, dispositivos físicos ni todos los estados de las 35 pantallas. No hay POST, checkout, envío de correo ni cuentas reales en el runner. El nuevo contexto no cierra la auditoría UX ni el control distribuido pendiente. No se hicieron commits, push, migraciones remotas ni despliegues.

Smoke público y autorización operacional correctos, salida 0 (`.data/app-context-public-smoke.log`); `git diff --check` correcto. Se dejó el servidor en `http://127.0.0.1:3122` con los datos de demostración. No se modificaron las páginas legales ni la ayuda porque este bloque conserva funciones, controles y reglas comerciales visibles.

## Duodécimo bloque · Resúmenes de eventos de cobros en la base

Diagnóstico del 30/11/2026: `admin-metrics.ts:revenueByMonth` y `company-finance.ts:financeReport` descargaban los eventos de pago de la ventana y los sumaban en JavaScript. `tests/payment-report-scale.test.ts` reprodujo **2.420 filas individuales** entre las dos consultas de informe; los controles de importes y filtros aprobaban antes del cambio (`.data/payment-report-before.log`: una prueba de lectura individual fallida y dos controles aprobados). El fixture contiene 1.200 cobros pequeños, devoluciones, contracargo, recuperación, USD, moneda sin cotización, fechas estimadas, un espacio excluido y otro archivado con historia conservada.

`src/server/payment-report.ts:paymentMonths` ahora obtiene sumas y cantidades por mes, tipo, moneda y marca de fecha estimada con SQL parametrizado. El join conserva la misma exclusión `excludeFromMetrics: false`; no elimina historia de espacios archivados ni filtra por el estado actual de la factura para reinterpretar eventos pasados. Los dos informes usan esos grupos. Las cantidades de eventos, cotizaciones desconocidas y fechas estimadas se acumulan por el conteo original, no por cantidad de grupos.

En el fixture se obtienen **11 grupos por informe para 1.210 eventos seleccionados**. Se conserva bruto de octubre 12.012 y 1.200 eventos; ingreso neto de eventos de noviembre 2.970 y nueve eventos; en Finanzas noviembre mantiene bruto 3.050, reversas 80, gastos 1.200, tres importes sin conversión y dos fechas estimadas. El neto informado acumulado sigue en 10.800, liberado 5.400 y pendiente de liberación 5.400. La paginación de 50 comprobantes y sus 1.202 registros totales no se cambian. La consulta conserva el límite inferior anterior; los consumidores siguen mostrando sólo sus meses, ignorando los grupos de meses posteriores a la ventana visible. Una ventana sin eventos produce meses en cero sin borrar el historial paginado.

La regresión dirigida inicial aprobó 26 pruebas en cuatro archivos de informes, negocio y administración (`.data/payment-report-targeted.log`). Después se añadieron dos comprobaciones específicas de grupos y ventana vacía: cinco pruebas específicas aprobadas (`.data/payment-report-complete.log`). TypeScript correcto (`.data/payment-report-typecheck.log`). No sumar estas ejecuciones como pruebas únicas adicionales.

Es una reducción de registros transferidos a Node, no una medición de RAM, p95, plan de ejecución productivo o velocidad general del panel. La conversión sigue usando la referencia actual existente; la salida monetaria sigue siendo numérica y no se afirma eliminar todos los límites de representación binaria. El detalle de gastos, costos activos, overview, retención, altas/embudo y exportaciones requieren trabajo separado. No se modifica la estimación de comisión, acreditación, MRR, precio contratado ni estados de suscripción; no se hacen escrituras o consultas a Mercado Pago desde este helper. No hay migraciones nuevas en este bloque.

Regresión general: **670 pruebas de aplicación aprobadas, tres omitidas, cero fallidas; 16 pruebas de despliegue aprobadas**, salida 0 (`.data/payment-report-final-suite.log`). Las omitidas siguen requiriendo PostgreSQL con pools independientes. Los avisos de deprecación de `pg` del noveno bloque siguen visibles; no se ocultaron ni se cambió el driver para silenciarlos. No se ejecutó CI remoto.

Compilación optimizada y arranque correctos. El runner local ignorado `.data/qa-payment-report.mts` creó sesiones independientes ficticias de cliente y administrador, un registro de cobro de demostración con su evento y un gasto ficticio. Obtuvo **26 respuestas autenticadas HTTP 200**, con `no-store` y sin los marcadores de error comprobados: las 23 rutas de app del bloque anterior, más `/admin`, `/admin/finanzas` y `/admin/finanzas?pagos=2`. La página Finanzas incluye bruto 7.499 y neto informado 7.176,54 del fixture (`.data/payment-report-build-http.log`); no se obtuvo ese neto mediante un cobro ni una consulta al proveedor. No se imprimen tokens de las sesiones. El smoke público y de autorización operacional también terminó con salida 0 (`.data/payment-report-public-smoke.log`).

`git diff --check` correcto; servidor de demostración en `http://127.0.0.1:3122`. No se hizo una revisión visual nueva ni se operaron botones; estas comprobaciones HTTP no sustituyen UX, dispositivos físicos ni la conciliación real. No se modificó ayuda, chatbot o documentación legal porque las funciones y condiciones visibles se conservan. No se hicieron commits, push, migraciones remotas ni despliegues.

## Decimotercer bloque · Conteos de clientes sin descargar sus historiales

Diagnóstico del 30/11/2026: `admin-metrics.ts:funnel` cargaba todos los titulares con sus espacios y una muestra de movimientos; `signupsByDay` descargaba las fechas individuales; `retention` cargaba los titulares de la cohorte y su historial de días activos. La reproducción de `tests/customer-metrics-scale.test.ts` midió **812 filas de usuario entre las tres lecturas** y **428 filas de actividad**. No son 812 personas distintas: los informes releían subconjuntos de las mismas personas. Los tres controles de resultados originales aprobaban y el control de lectura individual fallaba (`.data/customer-metrics-before.log`).

`src/server/customer-metric-queries.ts` implementa las tres consultas de conteo, parametrizadas y sin devolver identidades. Usa `EXISTS` para conservar la condición de titular de al menos un espacio no excluido, sin usuario eliminado. Varios espacios no multiplican al titular; ser lector de otro espacio no lo convierte en dueño. Embudo conserva cuatro conteos independientes; la bienvenida y primera acción sólo se consideran en espacios propios no excluidos, no en el espacio interno de prueba o uno compartido como lector. Se conserva el tratamiento histórico previo de espacios archivados.

Altas mantiene el calendario UTC que ya utilizaba. Retención mantiene el calendario argentino y los días exactos D7/D30, considerando elegible sólo una cohorte cuyo día ya se completó. No transforma D8 en D7 ni incluye actividad previa al comienzo configurado de medición. La conversión de `createdAt` a día argentino es explícita en SQL, y el día actual se pasa como parámetro; el resultado no cambia al poner la conexión de prueba en `Pacific/Honolulu`. Se conserva la hora exacta del límite de inicio de medición y el comportamiento sin configuración; no se alteran automáticamente las definiciones comerciales ni se unifican calendarios durante una optimización.

En el conjunto ficticio se mantienen embudo **305 / 153 / 103 / 60**, **203 altas** en la ventana y retención D7 de **302 elegibles / 151 regresos / 50 %**; D30 mantiene **101 / 26**. El retorno agregado tiene una fila de embudo, tres días con altas y dos cohortes: **seis filas**, sin cargar los usuarios o sus historiales individuales a Node. Esto mide registros transferidos, no el trabajo total de PostgreSQL, p95, memoria máxima ni capacidad real para cierta cantidad de clientes.

Regresión dirigida inicial: 27 pruebas aprobadas en cuatro archivos (`.data/customer-metrics-targeted.log`). Se completaron después nueve pruebas específicas (`.data/customer-metrics-complete.log`), incluyendo cambio de día a las 03:00 UTC de Argentina, corte de inicio de medición con hora, conexión SQL con otra zona horaria y base sin clientes con ceros/tasas no aplicables. TypeScript correcto (`.data/customer-metrics-typecheck.log`). No sumar ejecuciones dirigidas como casos únicos adicionales.

No se modifica `overview` ni la asignación de suscripciones, MRR, cobros, comisiones o permisos administrativos. Las colecciones de overview, gastos y exportaciones permanecen pendientes; no se declara finalizado F09 ni la auditoría UX. No hay migración nueva ni servicio externo añadido en este bloque.

Regresión general: **679 pruebas de aplicación aprobadas, tres omitidas, cero fallidas; 16 pruebas de despliegue aprobadas**, salida 0 (`.data/customer-metrics-final-suite.log`). Las tres omitidas siguen requiriendo PostgreSQL con pools independientes. Se mantienen visibles los avisos de deprecación de `pg` previamente documentados; no se actualizó el driver ni se afirma compatibilidad con pg 9. No se ejecutó CI remoto.

Compilación optimizada y arranque correctos. El runner sintético del bloque anterior obtuvo **26 respuestas autenticadas HTTP 200**, con `no-store` y sin los marcadores de error comprobados, incluyendo `/admin`, `/admin/finanzas`, su segunda página y las 23 rutas de aplicación indicadas (`.data/customer-metrics-build-http.log`). El smoke público y de autorización operacional terminó con salida 0 (`.data/customer-metrics-public-smoke.log`). Esto comprueba respuestas del servidor, no un login OAuth ni una nueva revisión visual de controles o dispositivos físicos.

`git diff --check` correcto; servidor de demostración en `http://127.0.0.1:3122`. No se hicieron commits, push, migraciones remotas, cobros ni despliegues. Ayuda, chatbot y textos legales se conservan porque las funciones y definiciones visibles no cambian en este bloque.

## Continuación del 30/11 · Concurrencia, exportaciones y recuperación

Estos resultados posteriores actualizan los pendientes de los bloques anteriores; sus registros históricos no se reinterpretan como pruebas que ya hubieran pasado entonces. Todo el trabajo permanece local, sin publicación.

- **PostgreSQL independiente:** distribución portátil oficial 16.16, checksum SHA-256 comprobado, sólo loopback 127.0.0.1:55432 y datos ficticios. No se instaló un servicio del sistema. Las siete pruebas de `tests/postgres-concurrency.test.ts` pasaron realmente: cuota compartida, alta única con proveedor simulado, cierre único de tarjeta, reintento de pago de deuda con mismo recibo, dos pagos distintos concurrentes, cancelación única de deuda y exportación consistente durante una edición concurrente. Evidencia: `.data/pg16-snapshot.log`. No equivalen a un checkout sandbox ni a CI remoto.
- **Resumen administrativo:** `admin-metrics.ts:overviewSpaces` recorre por cursor lotes de 200 espacios conservando los cálculos y filtros. Fixture de 507 espacios; contempla el fallo de una página sin devolver un resumen parcial. `.data/overview-pool-targeted.log`: cinco pruebas de overview y configuración de pool aprobadas. Las colecciones anidadas de cada espacio aún pueden crecer; no se promete memoria constante ni snapshot global de todos los indicadores.
- **Pool:** `database-pool.ts` rechaza cero, negativos, fracciones y valores inválidos en `DB_POOL_MAX`; el predeterminado sigue siendo cinco. Evita que cero termine convertido silenciosamente en el valor predeterminado del driver. No determina el presupuesto real de conexiones del proveedor ni modifica su configuración.
- **Exportaciones:** `io.ts` y `admin-export.ts` consultan lotes de 500 con orden estable dentro de RepeatableRead. El archivo final sigue armado en memoria. Los controles de permiso, auditoría, exclusión comercial y filtros se mantienen. Las pruebas incluyen más de 1.000 movimientos, 501 usuarios y 502 facturas; la prueba de PostgreSQL mantiene el valor original de una fila modificada mientras se exporta. CSV comparte escape de fórmulas/control y conserva números negativos válidos; no se afirma protección universal tras reabrir y volver a guardar archivos en Excel.
- **Importación:** la detección del separador de CSV reconoce encabezados en registros lógicos, incluyendo títulos bancarios previos y texto entre comillas. `tests/csv-detection.test.ts` reproduce el error anterior con comas en el título y datos con punto y coma; 18 pruebas de regresión dirigidas aprobadas (`.data/csv-detection-targeted.log`).
- **Respaldos:** se confirmó un desplazamiento de fechas al serializar timestamps sin zona mediante el driver. `backup-store.ts` ahora lee texto temporal de PostgreSQL y verifica también huellas del contenido antes de confirmar una restauración. La copia antigua ambigua requiere zona de origen explícita; no se adivina. CLI reales, base local: 59 tablas y 1.072 filas coinciden, `.data/backup-rehearsal-fixed.log`. Siete pruebas de cifrado, restauración, corrupción con igual cantidad de filas y fechas antiguas aprobadas (`.data/backup-integrity-final.log`). No se tocaron respaldos reales. Copia externa y PITR siguen diferidos.
- **Checkout:** `checkout-state.ts` distingue una solicitud sin completar de un pago asociado pendiente, en proceso, autorizado, en mediación o aprobado. En estos últimos casos se bloquean reemplazo, descarte y reapertura del checkout para no duplicar operaciones mientras se verifica el resultado. Una solicitud con más de 24 horas recibe un aviso de revisión, sin baja ni vencimiento artificial. Interfaz, ayuda y chatbot explican la diferencia. 108 pruebas de billing, estados públicos, tarjeta de plan y acciones de compra aprobadas (`.data/checkout-state-targeted.log`). Son pruebas locales con proveedor simulado, no operaciones reales.
- **Landing:** la comparación deja de afirmar que todas las apps bancarias carecen de ciertas funciones; explica que sus capacidades varían y que Guafra calcula con los datos cargados o importados, sin conexión bancaria automática. La comprobación visual nueva sigue pendiente en este punto del registro.

El ensayo inicial de respaldo detectó el error antes de corregirlo; su log no es evidencia de éxito. Los últimos registros indicados corresponden a la corrección. La suite completa y la revisión visual posteriores se documentarán por separado. La recepción por correo continúa desactivada por decisión del usuario; las respuestas se mantienen en el chat. No se activaron campañas de marketing, servicios pagos ni cambios de planes comerciales.

## Gastos administrativos y observación CSP

`financeReport` descargaba los gastos completos de seis meses para calcular totales; `FinanceDashboard` sólo mostraba los primeros 20 sin navegación. Ahora los totales mensuales se agrupan por mes/moneda en SQL, y el detalle usa páginas estables de 20 con navegación. El fixture de 53 gastos comprueba tres páginas sin duplicados, 510 ARS de gasto mensual en cada página y dos registros sin cotización que no se convierten en cero. Veinte pruebas de finanzas, eventos y regresiones administrativas aprobadas (`.data/expense-scale-targeted.log`). No se reemplaza neto del proveedor por comisión estimada.

F11 se prepara como ensayo explícito `PUBLIC_CSP_OBSERVE=true` en build local: cabecera Report-Only sólo en rutas públicas, hash del script de preferencias, avisos en consola y ningún endpoint de recolección ni envío a terceros. Desactivado por defecto; no altera la política aplicada ni vuelve dinámicas las páginas cacheadas. Dos pruebas aprobadas (`.data/public-csp-targeted.log`). La hidratación de Next puede producir avisos esperados: no habilitar esta política como bloqueo sin resolverlos y validar todos los recursos. No es una corrección completa de CSP pública.

Consulta actual del registro npm para dependencias productivas: cero avisos en `.data/continuous-dependencies.json`. Esto no certifica ausencia de vulnerabilidades desconocidas o errores del código propio.

## Continuación del 02/12
La actualización de seguridad, separación de estilos, corrección de contexto de pagos, resultados y límites se documentan en [verificacion-local-20261202.md](verificacion-local-20261202.md). Ese registro distingue las pruebas posteriores de los resultados históricos de este archivo. No se publicó la rama.
