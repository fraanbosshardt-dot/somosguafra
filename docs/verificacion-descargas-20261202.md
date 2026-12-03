# Descargas consistentes · 02/12/2026

## Diagnóstico

`src/server/io.ts:exportBackup` obtenía las entidades del espacio con consultas independientes en `Promise.all`. `src/server/admin-accounts.ts:exportAccountData` hacía lecturas independientes de usuario, espacios y conversaciones. Ninguno fijaba una única instantánea. Una edición concurrente podía hacer que cuentas y movimientos representaran momentos distintos. Además, las consultas de movimientos descargaban todo el historial en una sola respuesta.

Reproducción local anterior: 1.003 movimientos propios en una lectura (`.data/backup-json-before.log` y `.data/account-export-before.log`). Dos pools de PostgreSQL: después de leer la cuenta original, el segundo pool editaba cuenta y movimiento de forma atómica; el JSON conservaba la cuenta original pero incluía el movimiento ya editado (`.data/backup-json-snapshot-before.log`). No se tocó información de clientes.

## Corrección

Cada servicio abre una transacción de lectura RepeatableRead con tiempo máximo de 60 segundos. El usuario/membresías y datos de esa descarga pertenecen a la misma instantánea. Se conservan los formatos v2 del espacio y v4 de la cuenta; ninguna ruta de importación/restauración nueva se incorpora.

`export-rows.ts` comparte el recorrido por cursor de hasta 500 registros principales, con orden estable por ID. Las relaciones anidadas conservan sus campos. Los chats de la descarga personal usan su ID para paginar y lo retiran de la salida para mantener el formato previo. Se conserva la exclusión de notas internas, secretos de autenticación y facturación del dueño cuando descarga un invitado.

## Hallazgo adicional N01 · permisos de facturación del respaldo

Prioridad P1, confirmado en código y reproducción local de la ruta. `app/exportar/respaldo/route.ts` sólo exigía pertenecer al espacio y `exportBackup` incluía siempre suscripción y facturas. Un invitado podía solicitar ese JSON del espacio aunque la otra descarga personal sí ocultara la facturación del dueño. No se intentó ese acceso en producción ni se confirmó que otra persona lo haya utilizado.

La ruta ahora obtiene el permiso de la membresía autenticada: sólo `OWNER` permite incluir facturación. El servicio excluye por defecto suscripción/facturas (`null`/`[]`); no toma roles ni permisos del query string. Se mantiene el formato JSON v2 y la descarga de datos financieros compartidos para EDITOR/VIEWER. Pruebas de los tres roles y de contenido real con/sin permiso en `backup-route-permissions.test.ts` y `export-batches.test.ts`. La reproducción inicial de ruta está en `.data/backup-permissions-before.log`.

No se alteran roles, datos, contratos, facturas ni el acceso a otros módulos. Ayuda/chat se actualizan donde se explican las descargas; esta corrección no añade proveedores, finalidades de uso ni condiciones comerciales que requieran reescribir TyC/Privacidad.

El JSON final y las relaciones anidadas siguen en memoria. No se afirma memoria constante, streaming ni capacidad demostrada con 100.000 usuarios. Una transacción que falla no devuelve un archivo parcial. Estas descargas de datos no equivalen al respaldo cifrado operativo de la base ni habilitan restauración automática: Ayuda y chatbot lo explican.

## Pruebas

- `tests/export-batches.test.ts`: 1.003 movimientos, ausencia de otro espacio, formato y filas únicas; consultas de hasta 500; fallo de segunda página rechaza sin cambiar datos, reintento completo; descarga personal de invitado sin facturación ajena ni hash de contraseña.
- `tests/postgres-concurrency.test.ts`: exportación del espacio y exportación personal durante una edición desde otro pool. Se compara el JSON que recibe el cliente y se comprueba que el cambio del escritor sí quedó guardado independientemente.
- Regresiones de administración, derechos de acceso, conversaciones y experiencia: 59 pruebas aprobadas en cinco archivos; `.data/account-export-targeted.log`. TypeScript correcto en `.data/account-export-typecheck.log`.

Después de incorporar N01: **63 pruebas dirigidas aprobadas en seis archivos** y TypeScript correcto (`.data/download-permissions-targeted.log`, `.data/download-permissions-typecheck.log`). Build optimizado correcto con esas fuentes; 26 respuestas autenticadas en `.data/releasehold-build-http.log`. Comprobación de las dos descargas reales contra el build: attachment JSON, no-store, registros propios y rechazo sin sesión (`.data/releasehold-json-http.log`). Otra base PostgreSQL nueva con dueño/invitado ficticios comprobó ambas rutas y sus permisos: cuatro respuestas correctas conservando registros compartidos y ocultando facturación sólo al invitado (`.data/releasehold-roles-http.log`). No son capturas ni validación de botones visuales.

Cierre recuperado el 03/12: `.data/releasehold-final-suite.log` registra **759 pruebas de aplicación aprobadas en 111 archivos, cero fallidas u omitidas, y 16 de despliegue aprobadas**. Incluye los catorce casos multipool, con las dos descargas JSON durante una edición concurrente. Estos son los resultados de aceptación del árbol final, a diferencia de los comandos intermedios que se explican abajo.

La ejecución general iniciada antes de completar el segundo servicio se interrumpió al detectar que estaba mezclando estados del árbol de trabajo; `.data/closure-final-suite.log` no es una aceptación final. No se ocultan los fallos previos ni se suman ejecuciones dirigidas al total de casos únicos. El cierre final y sus límites se incorporan al [informe consolidado](cierre-auditoria-local-20261202.md).

El primer fixture multipool de descarga personal comparaba un objeto Decimal interno con el string serializado del JSON. `.data/json-personal-check.log` muestra que la descripción/importe eran originales, pero los tipos de la comparación diferían. El fixture se corrigió para comparar la salida JSON real, sin modificar el servicio para acomodar la prueba. Las ejecuciones intermedias `.data/download-final-suite.log` y `.data/accepted-final-suite.log` no son resultados de aceptación del árbol final: la primera precede esa corrección de fixture y la segunda precede N01. No se presentan como suites aprobadas.
