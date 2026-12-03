# Stock de cereal y concurrencia · 02/12/2026

Continuación local de la auditoría. Rama sin publicar; no se consultó ni modificó información productiva, ni se operó una integración bancaria o de pagos.

## Diagnóstico reproducido

`grain.ts:moveStock` usaba `max(0, stock + variación)`. Si se registraban 12 toneladas vendidas contra un stock cargado de 10, se guardaba cero: desaparecía la diferencia. Al editar o anular esa venta, sumar sus 12 toneladas completas ya no era la inversa del descuento realizado. Ese recorte tampoco permitía detectar que dos ventas simultáneas estaban consumiendo más stock que el registrado.

Otra reproducción: se admitía una venta de 0,0004 t cuyo ingreso era positivo, pero la columna de cantidad de tres decimales quedaba en cero. También el precio por tonelada, la cotización y el porcentaje de impuesto podían usarse en el cálculo con más decimales que los que finalmente se guardaban, impidiendo reconstruir el neto a partir de los datos persistidos.

Evidencia anterior a los cambios: `.data/grain-stock-before.log` tiene cuatro reproducciones fallidas y tres controles aprobados; `.data/grain-fields-before.log` reproduce tres diferencias de precisión adicionales. Las omisiones de ese segundo comando son casos excluidos por el filtro de ejecución, no la validación final.

## Corrección acotada

- Si existe una fila de stock para ese cereal, una operación que lo dejaría negativo se rechaza. No se recorta la variación. La validación ocurre bajo el bloqueo del espacio y en la misma transacción que venta, cuenta, pendiente y recibo de operación.
- Si falla una alta o edición, se revierte todo. El caso de cambio de cereal verifica que tampoco quede guardado el stock devuelto al cereal original antes de fallar el descuento del nuevo.
- El seguimiento sigue siendo opcional: sin stock cargado se permite registrar una venta y su anulación, sin crear automáticamente una fila de stock.
- Cantidades: hasta tres decimales en toneladas, equivalentes a dos en quintales; se conserva un kilogramo (`0,001 t = 0,01 qq`). El stock puede ser cero; una venta debe tener cantidad positiva.
- Los valores utilizados para calcular el cobro deben caber en sus columnas: precio por tonelada con dos decimales, impuesto con tres y cotización de conversión con seis. Se rechaza un valor no representable con mensaje explícito; no se cambia silenciosamente para que la operación pase.

No hay cambio de esquema, conversión de monedas, precio comercial ni interpretación de un cobro de Mercado Pago. Son registros personales de ventas y cuentas ficticias de las pruebas. Se actualizaron el formulario, el texto de Cereal sin vender, Ayuda y una respuesta específica del chatbot.

## Pruebas dirigidas

55 pruebas aprobadas en seis archivos: stock, ediciones, venta mensual, atomicidad, reintentos y precisión. TypeScript correcto. Registros `.data/grain-stock-targeted-complete.log` y `.data/grain-stock-typecheck.log`. Los once casos del archivo nuevo incluyen venta cobrada y por cobrar, rollback de edición y cambio de cereal, venta exacta y anulación, stock opcional, cantidades no representables y cálculo con datos no persistibles.

`tests/postgres-concurrency.test.ts` pasó de siete a doce casos, todos ejecutados con PostgreSQL 16.16 local y dos pools independientes (`.data/stockrace-postgres.log`):

| Caso adicional | Resultado observado |
|---|---|
| Dos ventas de 0,75 unidades sobre una tenencia de 1 | Sólo una se registra; queda una única venta y saldo 975 después de comprar por 100 y vender por 75 desde saldo 1.000 |
| Dos ventas de 6 t contra 10 t registradas | Sólo una se registra; quedan 4 t y saldo 1.600 desde 1.000, sin otra venta parcial |
| Reenvío simultáneo de una venta de 3 t con el mismo recibo | Ambos obtienen la misma venta; quedan 7 t, un cobro y saldo 1.300 |
| Dos anulaciones simultáneas de la misma venta | Una anulación; vuelven 10 t, saldo 1.000 y una sola reversa |
| Dos anticipos de 60 sobre deuda de capital 100 | Sólo uno se acepta; capital restante 40 y saldo 940 |

Se conservan los siete casos anteriores: cuota compartida, checkout único con proveedor simulado, cierre de tarjeta único, reintentos y límites de deuda, cancelación única y snapshot de exportación durante una edición. La ampliación no significa que se haya probado toda combinación posible entre todos los servicios.

## Datos anteriores y revisión visual

Verificación posterior del código compilado: build optimizado y TypeScript correctos, 26 respuestas autenticadas correctas (`.data/qa-final-review-v7.log`), smoke público y autorización operacional aprobados (`.data/grain-final-public-smoke.log`) y 67 rutas sin fallos comprobados (`.data/grain-final-route-coverage.log`). Las pruebas HTTP no comprueban posiciones, solapamientos ni interacción visual de los controles.

Regresión final: **750 pruebas de aplicación aprobadas en 110 archivos, cero fallidas u omitidas**, más **16 pruebas de despliegue aprobadas**. Base PostgreSQL local nueva, datos ficticios, salida 0; `.data/grain-final-suite.log`. La ejecución incluye las doce pruebas multipool: no se suman nuevamente los casos dirigidos. Permanecen visibles los avisos de deprecación de `pg`; no se afirma compatibilidad con pg 9. `git diff --check` correcto. Sin commits, push, migraciones remotas ni despliegue.

No se reconstituyen stocks históricos. Si una operación anterior ya fue recortada a cero, el stock inicial real no puede inferirse a partir de la venta sola: hace falta revisar movimientos y cantidades con el titular. La protección evita nuevas pérdidas de esa diferencia; no certifica que los registros históricos estén corregidos.

El acceso al navegador sigue sin estar disponible para inspección automatizada. Se solicitó abrir la demo mediante la herramienta del panel de Codex y la respuesta fue `queued`; eso no confirma que se haya mostrado una página. No se intentó eludir el control de URL de Brave, abrir un túnel público ni publicar para obtener capturas. El texto de los formularios se verificó por código; sus píxeles nuevos siguen pendientes de comprobación visual.
