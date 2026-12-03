# Continuación local · 02/12/2026

No hubo commit, push, despliegue, migración remota ni modificación de datos productivos. Continúa la rama `fix/integridad-local-20261124`. Los cambios previos se conservaron.

## Seguridad de dependencias

La consulta del 02/12 informó `cross-spawn` 7.0.6 afectado por [GHSA-ghv9-86vm-4v8m / CVE-2026-137199](https://github.com/advisories/GHSA-ghv9-86vm-4v8m). El aviso indica inyección de comandos en Windows al pasar argumentos no confiables a batch; no afirma que Linux esté afectado. En este árbol entra por `prisma → @prisma/dev → foreground-child`, no por un endpoint propio que se haya demostrado explotable. No se ejecutó el ejemplo de explotación.

Se actualizó únicamente ese paquete dentro del rango permitido a 7.1.2, sin scripts de instalación ni actualización principal de Prisma. El override anterior de `effect` se conserva. El lockfile fija la versión e integridad del paquete. `npm audit --omit=dev` vuelve a cero avisos (`.data/dependencies-fixed-20261202.json`); es una consulta a la base de avisos, no una garantía frente a errores desconocidos. Prisma generate 7.10.1 y migraciones sobre PostgreSQL ficticio funcionaron después de actualizar.

La primera regresión general de este día aprobó 721 pruebas de aplicación y 16 de despliegue, sin omisiones (`.data/dec02-full-suite.log`). Es anterior a la corrección adicional de contexto de pagos documentada abajo; no se presenta como la suite final de ese cambio.

## Carga de estilos

`nx.css` se importaba en el layout raíz aunque su diseño corresponde a ingreso, registro, verificación y bienvenida. Se movió la importación a las nueve páginas que usan AuthShell y a Bienvenida. El contenido, clases y reglas de esos formularios no cambiaron. Se siguieron las indicaciones de CSS global y orden de importación de la documentación incluida con Next 16.4.6.

Medición HTTP de los CSS enlazados en el HTML compilado:

| Ruta | Antes | Después | Estilos de acceso |
|---|---|---|---|
| Landing `/` | 5 archivos, 252.248 bytes | 4 archivos, 221.164 bytes | Ya no incluidos |
| `/ingresar` | No se registró baseline | 4 archivos, 175.883 bytes | Conservados |
| `/registro` | No se registró baseline | 4 archivos, 175.883 bytes | Conservados |
| `/recuperar` | No se registró baseline | 4 archivos, 175.883 bytes | Conservados |

Son bytes de contenido sin comprimir, no transferencia efectiva ni mejora de tiempo: la diferencia medida de landing es 31.084 bytes. Registros `.data/public-css-before.log` y `.data/css-scope-after.log`. El smoke de compilación ahora descarga los CSS del mismo origen y verifica separación y presencia de estilos en esas rutas; pasó (`.data/dec02-css-public-smoke.log`). Las 67 rutas del recorrido HTTP también pasaron (`.data/dec02-route-coverage.log`).

## Contrato vigente, historial y pagos en proceso

Diagnóstico: las consultas de «último pago» de Mi plan, API pública de plan y contratación tomaban la factura del espacio sin distinguir el acuerdo. Un rechazo de un contrato anterior con período posterior podía marcar como fallida la suscripción vigente y ocultar su cambio al anual. Tres reproducciones fallaron con esa consulta y el control de aislamiento seguía aprobando (`.data/plan-payment-context-before.log`). Además, la API usada por la landing no incorporaba la misma información de pago en verificación que Mi plan.

`src/server/plan-payment-context.ts` unifica el contexto de las cinco entradas: Mi plan, página de contratación, acción de contratación, API de plan y continuación desde landing. Si hay contrato activo, su referencia manda para interpretar una renovación; un intento nuevo no lo reemplaza. Sin contrato activo se usa la referencia del acuerdo que se está gestionando. El historial sigue completo y no se modifica ninguna factura.

Se verifica aparte cualquier pago del espacio pendiente, en proceso, autorizado o en mediación. Esto conserva el bloqueo aunque todavía no exista un acuerdo local o una factura más reciente esté rechazada. La comprobación no marca el pago como cancelado por edad. Un pago aprobado asociado a un checkout que aún figura pendiente también bloquea su reapertura/descarte mientras se concilia, como en el bloque anterior.

| Situación | Comportamiento esperado y comprobado en pruebas dirigidas |
|---|---|
| Contrato actual aprobado y rechazo de otro contrato | Se conserva activo; el rechazo anterior no se toma por renovación fallida |
| Renovación actual rechazada | Pide revisión, no ofrece otro alta ni cambio al anual; conserva el acceso ya cubierto |
| Renovación actual en proceso | Conserva acceso y posibilidad de cancelar futuros cobros; bloquea otro pago/cambio de ciclo mientras se verifica |
| Trial con checkout y pago en proceso | Conserva la fecha gratuita; no ofrece reemplazar, descartar ni abrir otro checkout |
| Pago en proceso sin acuerdo local | Mi plan pide revisión; no se genera un nuevo contrato |
| Otro espacio sin pagos pendientes | Conserva sus opciones propias; no hereda bloqueos del espacio anterior |

`public-plan.ts` expone estas opciones sin convertir un período ya pagado en un acceso vencido. La tarjeta sigue consultando el estado mientras haya verificación, incluso si se trata de una renovación. El backend de cobros conserva sus bloqueos y validación contra proveedor; esto no hace que el navegador active Pro. Las consultas de métricas no reinterpretan el historial de cobros por esta corrección.

134 pruebas dirigidas en seis archivos aprobadas, TypeScript correcto (`.data/plan-payment-context-complete.log`, `.data/plan-payment-context-typecheck.log`). Incluyen la API usada por la landing, referencias de contrato, separación de espacios, trial, período cubierto, reanudación/descarte y proveedor simulado. Se actualizó la ayuda y se agregó una respuesta específica del chatbot para contratos anteriores. No cambian precios, comisión, acreditación, condiciones legales ni el modelo comercial.

Prueba adicional contra Next compilado en otro puerto y PostgreSQL 16.16 independiente: seis consultas autenticadas de `/api/mi-plan` aprobaron los estados de la tabla, con `no-store`. Las dos solicitudes de página de contratación con dinero en proceso se redirigieron a Mi plan mediante la etiqueta meta del streaming de Next. Registro `.data/dec02-plan-context-http-final.log`. La primera versión del runner esperaba sólo HTTP 303/307 y falló al recibir HTTP 200 con redirección de streaming; se comprobó el comportamiento documentado por Next y el runner ahora exige el destino exacto de la etiqueta meta. No se confundió ese 200 con una contratación habilitada. No hubo POST, consulta al proveedor, pago ni correo; las claves de servicios del proceso de prueba se dejaron explícitamente vacías.

## Validación visual y límites

El 30/11 se observaron dos corridas sin suite de backend en paralelo, antes de quitar la espera de entrada del texto principal: rendimiento 81 y 84; accesibilidad, buenas prácticas y SEO 100 en ambas. Sus FCP fueron 1.534/1.522 ms; LCP 3.768/3.691 ms; TBT 334/247 ms; CLS 0. Se identificó el párrafo `.ws-lead` como elemento LCP con retraso de render. El título y párrafo móvil ahora se muestran de inmediato, manteniendo diseño y texto.

Esas cifras son históricas, no mediciones posteriores a eliminar la espera ni a separar CSS. No se calcula una mejora de velocidad sobre condiciones diferentes. No se repitió Lighthouse ni la comprobación visual completa de acceso/bienvenida el 02/12: el control nativo terminó la actividad porque no pudo determinar la URL actual de Brave con confianza suficiente. No se intentó sortear ese control con otra automatización. Las comprobaciones HTTP y de CSS no reemplazan los píxeles ni dispositivos físicos.

Recepción de correo, campañas, planes cloud, cambios productivos y pruebas reales de Mercado Pago conservan las decisiones y límites del [registro de implementación](implementacion-local-integridad-20261125.md). No se activaron como parte de esta continuación.

## Cierre de las verificaciones de este bloque

| Control posterior a la corrección de pagos | Resultado |
|---|---|
| `npm test` con base PostgreSQL 16.16 nueva y explícita | **734 pruebas de aplicación aprobadas en 109 archivos; cero omitidas o fallidas**, más **16 pruebas de despliegue** aprobadas. Salida 0. `.data/dec02-final-suite.log` |
| Build optimizado y TypeScript | Correctos. `.data/qa-final-review-v6.log` |
| Recorrido autenticado de app y panel tras el build | 26 respuestas correctas; sin marcadores de error comprobados y privadas sin caché pública. Mismo registro |
| API compilada de contexto de pagos | Seis escenarios aprobados; dos redirecciones de contratación al destino exacto. `.data/dec02-plan-context-http-final.log` |
| Smoke público, estilos de acceso y autorización operacional | Correcto, salida 0. `.data/dec02-final-public-smoke.log` |
| Cobertura ampliada de rutas | 67 respuestas correctas; privadas con no-store. `.data/dec02-final-route-coverage.log` |
| Audit de todas las dependencias, incluidas desarrollo | Cero avisos conocidos. `.data/dec02-all-dependencies-final.json` |
| Diff | `git diff --check` correcto; sólo avisos de normalización LF/CRLF. Sin commit ni publicación |

El servidor de demostración permanece en loopback `http://127.0.0.1:3122`, con datos ficticios y credenciales externas vacías. El auxiliar de sesión `http://127.0.0.1:3123/app` permite revisar esa app ficticia; `/admin` en ese mismo auxiliar abre el panel ficticio. Sólo existen en el runner ignorado `.data/qa-final-review.mts`, nunca en rutas de producción. No contienen tokens en URL ni permiten elegir destinos externos. No son cuentas ni accesos productivos.

La suite general incluye las pruebas multipool y los casos nuevos; no sumar las ejecuciones dirigidas como si fueran pruebas únicas adicionales. El aviso de deprecación del driver pg permanece visible y no indica por sí solo un fallo de los casos. No se ejecutó CI remoto ni se certifican los flujos externos, el rendimiento público real o todos los estados visuales a partir de este resultado.

La continuación posterior sobre integridad del stock, precisión y doce casos multipool se registra en [verificacion-stock-20261202.md](verificacion-stock-20261202.md). Sus resultados actualizan ese bloque sin convertir las cifras anteriores en pruebas realizadas después de la corrección de stock.

El cierre posterior, incluidas las dos descargas JSON y el permiso de facturación del respaldo, está en [cierre-auditoria-local-20261202.md](cierre-auditoria-local-20261202.md). Ese informe distingue el resultado final de los comandos intermedios y de las validaciones aún bloqueadas o aplazadas.
