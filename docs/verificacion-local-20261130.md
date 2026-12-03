# Verificación local · 30/11/2026

## Alcance y publicación

Rama `fix/integridad-local-20261124`, base `f018d3d7ce945f19dc384eb1b670605661f28750`. Cambios sin commit, push ni despliegue. No se aplicaron migraciones remotas, cobros, reembolsos, cancelaciones, envíos de correo ni modificaciones de datos productivos.

Detalle de implementación y limitaciones: [registro de trabajo](implementacion-local-integridad-20261125.md). Publicación y reversión futuras: [procedimiento](despliegue-controlado-local-20261125.md). Estos archivos no autorizan publicar.

## Evidencia automática

| Control | Resultado | Registro local ignorado |
|---|---|---|
| Regresión general | 721 pruebas de aplicación aprobadas en 108 archivos; ninguna omitida o fallida | `.data/releasecheck-full-suite.log` |
| Control de despliegues | 16 aprobadas, sin omisiones | mismo registro |
| PostgreSQL real | Siete casos multipool ejecutados; incluye concurrencia contable y snapshot durante exportación | `.data/pg16-snapshot.log` y suite general |
| Restauración con CLI reales | 59 tablas y 1.072 filas ficticias con contenido idéntico | `.data/backup-rehearsal-fixed.log` |
| Corrupción y fechas de copias antiguas | Siete pruebas dirigidas aprobadas, con rollback ante diferencias | `.data/backup-integrity-final.log` |
| Compilación optimizada | Compilación y TypeScript correctos; arranque Next local | `.data/qa-final-review-v3.log` |
| Lecturas autenticadas | 26 respuestas correctas, sin caché pública | mismo registro |
| Cobertura ampliada de rutas | 67 respuestas HTTP 200, sin errores de render detectados; privadas con no-store | `.data/qa-route-coverage-final.log` |
| Smoke público y autorización operacional | Correcto | `.data/releasecheck-public-final.log` |
| Dependencias productivas | npm audit no informa vulnerabilidades conocidas | `.data/continuous-dependencies.json` |

Los casos financieros usan proveedores simulados y datos ficticios. La compilación final incorpora además ajustes de presentación/animación verificados por navegador; no se suman ejecuciones dirigidas al total de casos únicos. El driver pg sigue emitiendo un aviso de deprecación por consultas superpuestas; las pruebas no lo ocultan. No se afirma compatibilidad con pg 9 ni ausencia de vulnerabilidades desconocidas.

El primer control ampliado de HTML confundió el digest vacío de un límite de render cliente/Suspense con una excepción. Se inspeccionó el marcador y se corrigió el detector para distinguirlo de errores de render; ese primer resultado no se presenta como un fallo de las 18 páginas públicas ni como evidencia aprobada.

## Revisión visual efectuada

Navegador Brave mediante control nativo; servidor optimizado local con base ficticia. Escritorio maximizado y emulación iPhone SE 375 × 667. La emulación no reemplaza Safari/iOS físico.

- Inicio de la aplicación en escritorio: jerarquía de saldo, acciones, cuentas y pendientes; sin superposición observada en esa vista.
- Presupuestos: resumen, selector de mes y editor de límites en escritorio; resumen y navegación inferior a 375 px. Importes del fixture: límite 500.000, gastado 152.510, previsto 50.000, margen 297.490. No se confunde el margen con el saldo bancario.
- Movimientos móvil: filtros agrupados, búsqueda, categoría y rango de fechas desplegado. Se comprobó la disposición de Desde/Hasta y su acción. No se guardó una operación durante esta comprobación.
- Configuración móvil: selector estable de sección y tarjeta de acceso Pro otorgado. Este fixture no representa una suscripción realmente cobrada.
- Chat móvil: inicio, respuesta automática de pago pendiente, formulario de atención humana separado del historial, cierre y reapertura en Inicio conservando «Mis conversaciones». El formulario no muestra la conversación detrás. No se registró un nuevo reclamo ni se envió correo desde esa prueba visual.
- Panel móvil: Resumen, menú por grupos, Conversaciones y Consultas del sitio. Se navegó entre estas últimas mediante el menú; permanecen separadas. El fixture tiene un caso para una persona y 28 consultas de formulario.
- La bandeja ocultaba los casos bajo una larga pila de filtros: ahora «Buscar y filtrar» se despliega a pedido, con todos sus controles. Se verificó cerrada y abierta; el primer caso queda visible sin abrirla.
- Landing móvil: portada, navegación y presencia del chat; auditoría Lighthouse desde DevTools.

Las capturas fueron observaciones del control nativo durante la sesión; no se inventan rutas de imágenes que no se hayan guardado. No se comprobó manualmente cada botón/estado de las 67 rutas. La cobertura HTTP no sustituye teclado completo, lector de pantalla, pagos sandbox, Safari físico ni todos los estados de formularios.

## Rendimiento y accesibilidad

Lighthouse 13.5.0, navegación móvil, servidor loopback. Primera corrida exploratoria con pruebas de backend en paralelo: rendimiento 73, accesibilidad 97, buenas prácticas 96 y SEO 100. FCP 1.609 ms, LCP 3.372 ms, TBT 755 ms, CLS 0, SI 1.664 ms. No usarla como baseline comparable contra una corrida sin carga de backend.

Hallazgos concretos y cambios: el enlace «devolución total» en `.ws-fine` se distinguía sólo por color; ahora está subrayado. Las apariciones de escritorio alternaban lecturas geométricas y cambios de clase: se agrupan lecturas antes de mutaciones y se elimina el `offsetHeight` forzado por elemento. En móvil se conserva la animación CSS sin duplicar los observadores/efectos decorativos de escritorio. Se mantiene visible todo el contenido si no hay soporte de animación. Analytics sólo se monta al construir en Vercel, evitando pedir su endpoint inexistente en el servidor local.

Segunda corrida de la compilación corregida, todavía próxima al final de la suite: rendimiento 80, accesibilidad 100, buenas prácticas 100, SEO 100; FCP 1.547 ms, LCP 3.812 ms, TBT 338 ms, CLS 0, SI 1.547 ms. La puntuación automática 100 no certifica accesibilidad completa. No se atribuye una mejora porcentual de velocidad a dos condiciones distintas. Las siguientes corridas sin suite se registrarán como mediciones de la versión actual, no como prueba retroactiva del rendimiento anterior.

## Límites que no se deben resolver activando producción

- Recepción bidireccional por correo y servicios cloud pagos: aplazados expresamente por el dueño. Las respuestas siguen en el chat.
- Marketing: no se habilitaron campañas ni envíos. Las preferencias no equivalen a autorización para lanzar campañas.
- Backups: el ensayo local está aprobado; retención externa, PITR y recuperación de infraestructura no están configurados por este trabajo.
- Mercado Pago: no se ejecutó sandbox ni se alteraron contratos reales. La comprobación operativa remota/credenciales permanece fuera de estas pruebas.
- CSP pública: existe un ensayo Report-Only opcional y desactivado por defecto. La política estricta de bloqueo requiere resolver los scripts de hidratación y medir compatibilidad con caché antes de aplicarla.
- Escalabilidad: no hay prueba que certifique 100.000 clientes. Las exportaciones leen por lotes pero el archivo final sigue en memoria; historiales grandes y presupuesto de conexiones requieren carga representativa y decisiones de infraestructura.
- Bitcoin de ocho decimales, reconstrucción histórica y deshacer integralmente refinanciaciones requieren un diseño de migración/versionado separado. Los caminos conocidos que perderían precisión o dejarían una modificación parcial se bloquean.
- Cumplimiento legal/fiscal y acuerdos de proveedores requieren validación profesional y operativa; no se declara cumplimiento certificado.
