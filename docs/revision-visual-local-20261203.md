# Revisión visual local · 03/12/2026

**Estado vigente: pasada local cerrada con el alcance y límites del [cierre final](cierre-final-local-20261203.md). Sin publicación.** Los checkpoints siguientes son el registro cronológico; «pendiente» o «en curso» en ellos describe ese momento y se resuelve en el cierre, salvo límites expresamente conservados.

La conexión nativa a Google Chrome pudo establecerse después de abrirlo con el mecanismo documentado del plugin Browser. El control reconoce `about:blank` y las rutas loopback; la conexión por extensión y el navegador integrado de este chat siguen sin estar disponibles. No se modificaron permisos ni se reparó manualmente el componente nativo.

Servidor optimizado ya verificado, fixture nueva y claves externas deshabilitadas (`.data/dec03-visual-demo.log`). Las capturas son observaciones efectivas del control del navegador en la conversación; no se inventan archivos de imagen guardados. Primera pasada: ventana 1920 × 1032, modo oscuro. No es todavía validación en Safari físico ni revisión de todas las combinaciones.

## Recorrido observado hasta el primer checkpoint

| Pantalla | Estados inspeccionados | Observación |
|---|---|---|
| Inicio | Disponible, compromisos, explicación desplegada y pasos revisados desplegados | Acciones y textos separados; guía muestra sólo el paso pendiente y conserva los completados bajo demanda |
| Movimientos | Diciembre vacío, noviembre con datos, cambio por flecha, búsqueda `Compra demo 250`, rango de fechas abierto | Filtros en una superficie; foco neutro; búsqueda devuelve una fila y egreso 10, resultado −10 |
| Ficha de movimiento | Editor con concepto/importe/categoría/cuenta/fechas/notas; eliminación separada | Sin superposición observada; contraste de botón destructivo deficiente en oscuro (V01) |
| Nuevo movimiento | Gasto, más opciones, Pendiente y Otra frecuencia | Campos se despliegan y redistribuyen sin pisarse; no se guardó una operación |
| Cuentas | Lista de cuatro cuentas, distintas monedas y alta desplegada | Saldos no mezclan monedas; campos y acción del alta separados |
| Ficha de cuenta | Saldo/gráfico, historial con 254 movimientos y seis páginas; corrección de saldo y editor desplegados | Formularios legibles, pero sus accesos quedan debajo de 50 filas (V02) |
| Revisión del mes | Cuatro tarjetas y siguientes pasos, zona superior e inferior | Botones de revisar cuentas y siguientes acciones separados y vinculados a cada tarjeta |
| Agro | Estado sin ventas, formulario, stock opcional y estimación mensual desplegada | Se observan las explicaciones de unidades/precisión y stock opcional; no se registra una venta |
| Próximos pagos y cobros | Filtros cerrados/abiertos, select nativo y orden A–Z aplicado | Cambia a una lista por nombre; no se borran coincidencias automáticamente |
| Registrar pago pendiente | Formulario y corrección desplegada | Importe, cuenta, fecha, total y edición separados; no se registra el pago. Botón Eliminar afectado por V01 |

## Hallazgos confirmados en esta pasada

| ID | Prioridad | Evidencia | Corrección recomendada |
|---|---|---|---|
| V01 | P2 / accesibilidad | En fichas de movimiento y pendiente, texto blanco sobre botón rosa de eliminación. `globals.css: .btn.danger` fija `color:#fff`, mientras `--red` pasa a `#F2B8B5` en oscuro | Color de texto destructivo por tema, conservando el rojo actual y la confirmación de la acción |
| V02 | P2 / usabilidad | Ficha de cuenta poblada: editar y corregir saldo aparecen tras gráfico y hasta 50 movimientos. Código: `app/cuentas/[id]/page.tsx` coloca esa tarjeta después del historial/paginación | Ubicar las acciones de gestión cerca del saldo, manteniéndolas plegadas y conservando historial y funciones |

La revisión continúa por el resto de módulos, Configuración, administración, páginas públicas y tamaños móviles. Esta tabla no convierte una muestra en comprobación de todos los botones ni modifica el cierre de backend de 759 pruebas.

## Segundo checkpoint: calendario y planificación

| Pantalla | Estados observados | Resultado / límite |
|---|---|---|
| Calendario | Diciembre, selección del día 20 y sus dos eventos | El número selecciona el día; el espacio vacío de la celda no lo hizo. Revisar área de pulsación en móvil antes de clasificarlo como defecto |
| Tarjetas | Alta ficticia simple, ficha, carga de resumen abierta, opciones y editor | Tarjeta de prueba visual creada sólo en fixture. El editor propone detallado aunque la tarjeta es simple: V04 confirmado en código; no se guardó ese cambio |
| Deudas | Lista ARS/USD, ficha de préstamo con pago parcial, cronograma y refinanciación desplegados | Formularios sin superposición. Próxima cuota muestra total original 4.000 aunque quedan 3.000; requiere aclarar importe pendiente. Refinanciación hereda primer vencimiento abierto pasado: revisar sin imponer una nueva regla comercial |
| Flujo de caja | Tabla resumida/desglosada, composición mensual y día a día expandido | Componentes separados. Proyección pendiente 59.000 y primer día 54.000 coherentes con fixture; no representa conciliación externa |
| Presupuestos | Diciembre sin guardar con sugerencias, tres pasos de guía, noviembre con presupuesto, detalle de previstos y gastos | Límite 500.000, gastado 152.510, previsto 50.000, margen 297.490. Guía se pliega al terminar. Detalle distingue realizado y pendiente; 252 registros paginados |
| Objetivos | Meta poblada, editor y registro de ahorro desplegados | Editor y aporte se alternan, explicación indica que no mueve saldos. No se registra ahorro nuevo |
| Simulador | Compra ficticia 60.000 en seis cuotas, resultado y alternativas; escenarios Base y Optimista | Cálculo visible 6 × 10.000, tabla comparativa; optimista aplica sus ajustes. No se guarda operación financiera |
| Patrimonio e inversiones | Totales ARS, descomposición por moneda/deudas, alta de instrumento y alta manual | Total 1.233.490 coherente con dinero 1.334.490 menos deuda 101.000. No se compran instrumentos ni consultan credenciales |

### V04 — modo de tarjeta omitido en editor (P1)

`src/app/app/tarjetas/[id]/page.tsx`, propiedades `d` de `CardFields`, omite `mode: card.mode`. `card-fields.tsx` usa `d.mode ?? "DETAILED"`. Confirmado visualmente con tarjeta simple recién creada. Guardar una edición de nombre sin advertirlo podría convertirla a detallada. Corrección mínima: pasar modo real y validar conservación con prueba de renderizado/regresión. No modifica el modelo comercial ni requiere migración.

### Observaciones aún por contrastar

- Calendario: clic en espacio vacío frente al número del día.
- Deudas: `app/deudas/[id]/page.tsx` usa `fm(det.next.total)` para Próxima cuota. El cronograma muestra total original; comprobar cálculo del pendiente y comunicar pago parcial sin alterar capital ni historial.
- Refinanciación: fecha sugerida corresponde a `det.open[0]?.dueDate`, que puede ser pasada. Puede ser intencional para registrar una refinanciación histórica; no se considera por sí sola fallo monetario.

## Tercer checkpoint: configuración, móvil y administración

- Configuración: Perfil, Seguridad, Tus datos, Funciones, Mi plan (Pro regalado) y Compartir inspeccionados en escritorio. Se conservan marco y navegación; se abrió explicación de permisos. En fixture se activaron Bienes e Informes y se verificó el mensaje de éxito separado del botón. No se activó 2FA ni se borraron cuentas.
- Categorías: lista poblada y editor modal de Alimentación abierto/cerrado sin guardar. Recurrentes: búsqueda, editor modal, sección inferior de pausa/fin y costo anual. Importación: formulario, lista de 25 lotes y exportaciones; no se subió archivo ni se deshizo un lote.
- Informes: gráfico y comparativos poblados, año anterior sin datos, tabla por categoría. En móvil 375 el selector de cada mes recorta el año (V07).
- Chat: respuesta automática de pago pendiente, derivación, cierre/reapertura e historial. El formulario ocupa una pantalla propia: **no se ve la conversación detrás**. Al reabrir vuelve a Inicio, conservando historial. Verificado también a 375 × 667. No se registró un reclamo ni se envió una respuesta humana.
- Móvil real emulado mediante DevTools, sin scripts: 375 × 667 (Inicio, Movimientos con datos, Presupuesto/editor y chat); 320 × 667 (Configuración, selector agrupado y cambio Plan → Funciones). Tarjeta principal visible y prioritaria, formularios sin texto pisado en estos estados. No equivale a Safari físico.
- Tras reinicio del entorno se reabrió Chrome y la fixture, log `.data/dec03-visual-resumed.log`. Las modificaciones UI ficticias anteriores no se trasladan a esta nueva fixture. No se tocaron datos reales.
- Admin escritorio: las once secciones principales abiertas. Resumen con cuatro pestañas; cliente con seis pestañas; clasificación comercial desplegada con botón separado; cobros con suscripciones/intentos/pagos/cupones; Finanzas con resumen/cobros/gastos pagados/previstos/liquidación; comunicaciones con avisos/seguimiento/correos; sistema con estado/seguridad/problemas/integraciones; actividad, equipo y ajustes inspeccionados. Aún falta la pestaña Novedades, Contacto y redes, algunas acciones modales y la revisión pública.
- Soporte admin: reserva de respuesta adquirida en fixture, respuesta guardada «Pago en revisión» previsualizada e insertada en borrador, sin enviar. Aviso duplicado de reserva propia V08. Consultas del sitio abre su ruta separada con 28 casos y no redirige a Conversaciones.
- Admin móvil: 320 (Ajustes) y 430 × 667 (menú agrupado, Conversaciones, ficha y Responsable/estado/asignación). En 320 la marca se aproxima demasiado a Avisos y se recorta (V10). Campos de gestión se distribuyen sin pisarse a 430.

### Correcciones locales derivadas de evidencia

| ID | Corrección aplicada al código | Verificación actual |
|---|---|---|
| V01 | Token `--on-red` por tema; elimina blanco sobre rosa en `.btn.danger` | Contraste calculado oscuro 9,65:1 frente a 1,71:1 anterior; falta reobservación del build nuevo |
| V02 | Gestión de cuenta movida después del saldo y antes del gráfico/historial, mismos formularios | TypeScript pasa; pendiente nueva observación visual |
| V04 | `CardFields` recibe `mode: card.mode` | Dos tests de render real con fixture PostgreSQL (simple/detallado) pasan |
| V05 | Próxima cuota comunica pendiente y descuenta lo ya abonado sólo en presentación | Test de render de préstamo 100 con pago parcial 25 muestra 75; cronograma original conserva 100 |
| V07 | Comparador de informes apila los dos selectores bajo 520px | Pendiente reobservación visual del build nuevo |
| V08 | Aviso del servidor sobre otra persona excluye el mismo correo del administrador actual | No cambia bloqueo/reserva del backend; pendiente reobservación tras refresh |
| V10 | Cabecera admin bajo 360px reduce tipografía/marca/padding de acciones | Pendiente reobservación a 320px |

Pruebas nuevas: `.data/dec03-visual-regressions.log`, **3/3 pasan**; `.data/dec03-visual-typecheck.log`, **TypeScript pasa**; `git diff --check` sin errores (sólo avisos LF/CRLF preexistentes). Se inició build nuevo con fixture aislada (`.data/dec03-visual-fixed-build.log`); aún no se declara aprobado ni se atribuyen al navegador cambios que sigue sirviendo el build anterior.

Observación adicional menor: Finanzas muestra estado crudo `approved` en detalle del proveedor, mientras Cobros lo traduce. Pendiente decidir una etiqueta legible conservando el valor técnico en detalle/ayuda. No afecta el cálculo de dinero.

## Reobservación del build actualizado

El build `.data/dec03-visual-fixed-build.log` compiló correctamente, pasó TypeScript y respondió 26/26 rutas autenticadas sin error de render. Verificado visualmente después de renovar sesiones ficticias:

- V10: admin 320 × 667 muestra somosguafra completo y separado de Avisos/Salir.
- V07: comparador 375 × 667 muestra Noviembre 2026 y Diciembre 2026 completos en filas separadas; tabla mantiene desplazamiento horizontal propio.
- V02: en cuenta con 254 movimientos, Corregir saldo y Editar cuenta aparecen inmediatamente después del saldo, antes del gráfico/historial. Editor móvil abierto sin superposición.
- Ayuda: buscador/selector agrupado, 57 respuestas y FAQ desplegada con texto legible en móvil.
- Público móvil: portada, menú abierto/cerrado, ancla Precios y tarjeta Gratis/Pro, footer, Contacto (motivos y campos), cabeceras y navegación de Términos/Privacidad/Reembolsos/Cookies. No representa lectura legal profesional de su contenido ni prueba de todas las secciones intermedias. Precio sin configurar es deliberado en fixture; no se accionó contratar.

Nuevas observaciones: V11 (P2 propuesta) Contacto muestra siete motivos como tarjetas antes de los datos, exige bastante desplazamiento en celular; proponer selector compacto manteniendo motivos/explicación. V12 (P2 propuesta) en legales la pestaña Cookies seleccionada queda fuera del scroll horizontal inicial; alinear la activa automáticamente. V13 (P2 confirmado) tirador de reordenar cuentas sobre moneda en 375: se reservó espacio de encabezado `.sort-cell>.card>.chead{padding-right:40px}`; falta reconstruir y reobservar esta última regla.

Siguen pendientes de la revisión local: resto de páginas públicas/herramientas, estados más extensos de tarjeta detallada y bienes, algunos paneles del admin, claro/teclado/1280px y validación visual de V01/V04/V05/V08 en build actualizado. No se marca la auditoría visual completa.

## Cuarto checkpoint: público, búsqueda y guardado de presupuesto

- Escritorio claro 1280 × 667: búsqueda global `Compra demo 250` devuelve exactamente una fila de 10 ARS; Resumen de noviembre separa ingresos 0, gastos 165.510 y diferencia −165.510. Favoritos y reglas muestran lista y formulario de favorito desplegado, sin superposición.
- Traslado de presupuesto ejecutado **sólo en fixture local**: noviembre 500.000 + margen 297.490 → diciembre 797.490. Mensaje de éxito aclara que no mueve dinero; el destino queda con ese límite y el botón impide repetir/sumar sobre un mes ya configurado. No modifica saldos ni registros reales.
- Herramientas públicas: cuotas 60.000/6 = 10.000; préstamo sin interés 120.000/12 = 10.000; plazo fijo 100.000 al 36% por 30 días = 2.958,90 de interés; 50/30/20 para ingreso 100.000 (tabla); fondo de emergencia 100.000 × 6 = 600.000; conversor 100 USD = 100.000 ARS e inversión de monedas. La cotización 1.000 es ficticia/caché, no validación del proveedor.
- Quiénes somos, Seguridad, Productores, índice de Guías y primer artículo, Glosario (ancla CFT), Novedades públicos abiertos y observados a 1280 claro. No se ejecutan formularios externos.
- `/ingresar` con sesión válida redirige a Inicio, coherente con la autenticación existente; falta inspección anónima.

V11 y V12 se aplicaron localmente con cambios mínimos: Contacto conserva tarjetas en escritorio y ofrece selector con descripción en móvil; un único campo oculto `area` transporta la selección en ambos tamaños. La navegación legal envuelve las cuatro opciones bajo 900px, sin JavaScript. Se corrigió además el mensaje de Contacto para explicar aviso por correo y continuidad en el mismo caso web; no habilita recepción de correo ni cambia SLA. Junto a V13, requieren reobservación del build `.data/dec03-final-visual-build.log`.

## Quinto checkpoint: autenticación y pruebas dirigidas

- Build final visual provisional: compilación y TypeScript correctos, 26/26 rutas autenticadas responden sin error de render (`.data/dec03-final-visual-build.log`). Pruebas dirigidas de tarjetas, pagos parciales de deudas, contacto, operaciones de soporte, separación de bandejas y regresión visual: **44/44 en seis archivos**, `.data/dec03-final-targeted.log` (28,32 s). Aviso deprecado de `pg` por consultas solapadas en cliente de fixture: no se confunde con una prueba fallida; conservar para mantenimiento de harness antes de pg9.
- Contacto móvil actualizado: selector visible en 375, cambio Planes y pagos → Privacidad y datos actualiza descripción y placeholder; tarjetas extensas ya no anteceden los campos. Pendiente probar envío ficticio para constatar motivo recibido.
- Cookies móvil actualizado: todas las opciones legales (incluido Arrepentimiento) envuelven en filas; Cookies activa visible. Corrección V12 confirmada sin scroll lateral.
- Acceso anónimo: login 1280 y 375, registro 375 (sin aceptar términos ni crear cuenta), recuperación 375 (sin enviar correo). V14 confirmado: título de Recuperación excede ancho disponible; se limita ancho flexible y se ajusta h1 móvil a 26px. Falta reconstruir/reobservar.
- Login de cuenta Gratis **ficticia** ejecutado correctamente. No se guardó la contraseña en Chrome. Mi plan distingue Gratis, muestra indisponibilidad de cobros por claves ausentes en fixture y permite trial sin tarjeta. Trial activado en fixture: Inicio 3/12, vence 17/12, indica que no existe contrato y vuelve a Gratis conservando datos. No es prueba de Mercado Pago ni de correo externo.
- Se cerró la sesión inicial durante el ensayo de logout; el helper de esa sesión ya no es reutilizable por diseño (revocación real del token local), por lo que el siguiente acceso requiere login ficticio normal. No se alteró autenticación del producto.

## Cierre de esta pasada

Suite completa del árbol final: **762/762 en 112 archivos y 16/16 de despliegue**, cero fallos/omisiones, `.data/dec03-close-full-suite.log`. Build actual, TypeScript independiente, 67 rutas y auditoría de dependencias de producción correctos; detalle en el cierre final.

Reobservaciones que resuelven los pendientes anteriores:

- V01: botón Eliminar del movimiento ficticio en oscuro/móvil con texto oscuro legible; no se ejecuta la eliminación.
- V04: editor de tarjeta simple conserva «Solo el resumen (simple)». En la detallada se guarda compra ficticia 6.000/6: próximo resumen 1.000, total 6.000, disponible 44.000; cuotas, diálogo de adelanto cancelado y formularios de suscripciones, reintegros y fechas abiertos.
- V05: ficha móvil muestra próxima cuota pendiente 3.000 después de abonar 1.000 de 4.000.
- V08: tomar la conversación ficticia y pulsar Actualizar conserva un único aviso de reserva propia.
- V13: cuentas a 375px separan moneda ARS y tirador. V14: recuperación móvil reobservada con el título dentro del ancho.
- Contacto móvil: envío sintético al motivo Alianzas genera C-CDEHGA, visible en Consultas del sitio filtrando por código y `area=alianzas`. Correo externo deshabilitado; no se promete entrega real.
- Admin: Novedades, Sesiones y Contacto y redes observados; sin publicar ni cambiar permisos. Bienes activado sólo en fixture y alta móvil inspeccionada; stock de cereal desplegado con campos y botón separados.
- Chat reobservado en el build final: formulario de derivación independiente, sin texto de la conversación detrás; cierre/reapertura vuelve a Inicio. El historial y código del caso permanecen. No se registra otra derivación ni se envía una respuesta humana.

El calendario móvil selecciona el día 20 y muestra ARS 4.000 / USD 30 por separado; seleccionar toda la celda sigue como evolución opcional. Fecha histórica de refinanciación y traducción editorial de `approved` no se convierten en fallos monetarios confirmados. Safari físico, teclado/zoom exhaustivos y todas las combinaciones posibles no se declaran verificados.
