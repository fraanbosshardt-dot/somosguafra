# Despliegues y migraciones controlados

Preparación local del 25/11/2026. No se aplicó en Vercel/Railway ni se autoriza una publicación mediante este documento.

## Problema y cambio

El comando anterior de Vercel incluía `prisma migrate deploy`. Un build podía cambiar el esquema antes de comprobar que la compilación fuera correcta. Los bloqueos de ramas enumeradas no cubrían una rama nueva.

El nuevo recorrido es:

1. `ignoreCommand` evalúa el contexto, sin leer `.env`, instalar dependencias ni consultar la base.
2. Preview, desarrollo, contexto desconocido y ramas Git productivas distintas de `main` se omiten.
3. `vercel-build` vuelve a validar el contexto para impedir que forzar el build eluda el control anterior.
4. Exige `DATABASE_URL` explícita en el entorno del proceso.
5. Ejecuta `prisma migrate status`. Un error, migración pendiente/fallida o historia divergente detiene el build.
6. Sólo con historia correcta ejecuta `prisma generate` y `next build`.

No ejecuta `migrate deploy`, `db push`, `migrate resolve` ni comandos de restauración. `npm run build` sigue siendo el build normal de desarrollo/CI; las pruebas usan bases ficticias explícitas.

Fuentes primarias: [Vercel: ignoreCommand y sus códigos de salida](https://vercel.com/docs/project-configuration/vercel-json#ignorecommand), [Prisma: migrate status](https://www.prisma.io/docs/orm/v7/reference/prisma-cli-reference#migrate-status). Vercel interpreta 0 como omitir y 1 como continuar en este paso; esos códigos no representan aquí éxito/fallo de una compilación.

## Alcance y límites

Es un control del repositorio contra despliegues accidentales. No sustituye permisos de GitHub/Vercel, aprobación humana del release, aislamiento de secretos ni credenciales de base con privilegios limitados. Alguien con permiso para modificar el propio control podría cambiarlo.

Hasta que exista un entorno aislado se bloquean todos los previews. Para habilitarlos más adelante hay que revisar explícitamente esta política y proveer una base independiente, correo de prueba y credenciales sandbox; copiar secretos productivos no constituye aislamiento.

Un despliegue manual de Vercel que no aporta rama Git puede pasar si la plataforma lo identifica como producción; su autorización sigue siendo un paso operativo separado. No se ejecutó ese recorrido contra Vercel.

Antes de publicar, confirmar en el proveedor que la rama productiva sea `main`, que las variables de sistema estén disponibles y que la configuración efectiva use los comandos del repositorio. Revisar los previews ya existentes y el alcance de sus secretos requiere acceso al panel; no se modificaron esos recursos. No declarar F06 cerrado en infraestructura sólo porque estas pruebas locales pasan.

## Checklist para una publicación futura autorizada

- Revisar el diff y el commit exacto, migraciones SQL y compatibilidad con la versión aún desplegada.
- Completar el respaldo/restore aprobado. La copia externa y la retención/PITR siguen pendientes del proveedor; un archivo local o una prueba ficticia no los reemplazan.
- Ejecutar CI con PostgreSQL independiente. Los catorce casos multipool del cierre ya se ejecutaron localmente con PostgreSQL 16.16; eso no sustituye la ejecución del commit final en CI. Ver `cierre-auditoria-local-20261202.md`.
- Probar la migración en una base aislada. Revisar pérdidas de datos, locks y duración antes de cualquier operación productiva.
- Pedir autorización sobre el destino, commit y migración concretos. No aplicar cambios productivos a partir de este checklist por sí solo.
- Sólo tras autorización: aplicar por separado las migraciones aprobadas mediante el procedimiento de operación correspondiente. No hacerlo desde un preview ni desde el build.
- Comprobar el estado de migraciones y después publicar el código aprobado.
- Comprobar salud, inicio de sesión, operaciones contables ficticias en staging, conciliación/outbox y errores. No ejecutar cobros reales para verificar un despliegue.

La tabla nueva `OperationReceipt` es aditiva: debe existir antes del código que la utiliza. El build bloqueará esta publicación si sigue pendiente. No borrar ni reconstruir datos para hacer que el control pase.

## Reversión

Si falla el estado de migraciones o la compilación, detener el release e investigar: no resolver/aplicar migraciones automáticamente. La versión anterior desplegada continúa siendo la referencia hasta publicar otra con autorización.

Una reversión de código debe conservar la tabla aditiva y los recibos; no elimina movimientos ni necesita una migración destructiva. Evitar volver al antiguo comando de build que aplicaba DDL automáticamente. Restaurar una base productiva requiere su procedimiento y autorización específicos; nunca se hace como parte de estas pruebas.

## Evidencia local

- `tests/deployment-policy.test.mjs`: 16 pruebas del plan de herramientas, bloqueo de previews/ramas/contexto ausente, fallo de verificación y códigos reales de `ignoreCommand`.
- `tests/deployment-status.test.ts`: CLI real de Prisma sobre PostgreSQL PGlite en memoria con historia ficticia. La historia completa pasa; al retirar un registro de historia el comando informa pendiente y no lo aplica. El ejecutable real de build rechaza preview antes de invocar Prisma/Next. Los datos canario y el número de recibos/historia permanecen iguales después de las consultas.
- El primer fixture mantuvo una conexión abierta del adaptador y el CLI no pudo conectarse a PGlite. Se corrigió liberando la conexión antes del proceso hijo; no fue una caída productiva ni evidencia de un error de PostgreSQL remoto.
- No se ejecutó un despliegue real ni el pipeline completo contra la plataforma Vercel. Se probó la composición de pasos con ejecutor simulado y el comando de consulta real por separado.

`npm test` incorpora ambas familias: Vitest y luego `npm run test:deploy`. CI ya utiliza `npm test` y conserva su migración exclusivamente contra el servicio PostgreSQL ficticio de CI.

## Respaldo: fechas y verificación del contenido

Las copias nuevas llevan `timestampEncoding: postgres-text-v1`. PostgreSQL produce las fechas como texto dentro de una lectura consistente; el driver no las convierte a la zona horaria de Node. El cifrado autenticado y su versión siguen siendo compatibles. La restauración exige destino local vacío con las mismas migraciones, comprueba restricciones, cantidades y huellas del contenido por tabla antes del COMMIT; cualquier diferencia revierte la operación.

Una copia antigua que contenga fechas ISO para columnas sin zona horaria necesita `RESTORE_LEGACY_TIMEZONE`: la zona del proceso que produjo esa copia, no la que resulte cómoda para el destino. Si se desconoce, detenerse y conservar el original; no adivinar ni modificar la copia. Las fechas absolutas de columnas con zona conservan su instante. No se restauró ni reparó ninguna copia productiva durante este trabajo.

Ensayo local del 30/11: los CLI de respaldo y restauración sobre PostgreSQL 16.16 compararon 59 tablas y 1.072 filas ficticias, con contenido idéntico. La clave efímera del ensayo no se guardó. Esto demuestra el recorrido local de ese conjunto; no configura retención, copia externa, PITR ni recuperación de infraestructura. Esos servicios siguen pendientes de la decisión de planes del proveedor.
