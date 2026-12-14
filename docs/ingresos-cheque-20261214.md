# Ingresos por cheque

## Comportamiento

- Disponible en Nuevo movimiento → Ingreso → Medio de cobro: Cheque, sin requisito de Pro.
- Impuesto inicial del 1,20 %, editable o desactivable. Admite coma/punto y hasta tres decimales en el porcentaje. Se calcula con Decimal y el redondeo monetario del libro.
- El pendiente conserva bruto, porcentaje, cuenta prevista y neto; no crea movimientos ni aumenta el saldo. Próximos y Flujo muestran el neto esperado.
- Al acreditar se crean atómicamente INCOME por el bruto y EXPENSE por el impuesto, en la misma cuenta, fecha y mes, vinculados a una obligación propia. Esta se salda por la diferencia neta. Un impuesto cero no crea un gasto ficticio.
- La acreditación permite revisar bruto y porcentaje. Un cheque se acredita completo; no se crean cheques recurrentes ni cobros parciales automáticos.
- Inicio pide revisar la acreditación en el detalle del cheque. La selección múltiple usa el neto y porcentaje guardados y la cuenta elegida explícitamente.
- Corregir el ingreso recalcula ambos asientos. Abrir el gasto del impuesto dirige al ingreso. Eliminar el ingreso o su impuesto elimina la operación completa. Anular revierte ambas partes y reabre el pendiente; la tasa original permanece en los asientos anteriores.
- No ejecuta movimientos bancarios ni determina qué alícuota fiscal corresponde. El usuario indica el descuento de su operación.

## Persistencia y seguridad

Migración aditiva `20261214000000_cheque_income`: metadatos opcionales en Transaction y Obligation. Los registros existentes quedan sin cambios. Validación del servidor, operaciones atómicas y bloqueo por espacio; idempotencia de creación y rechazo de doble acreditación. No se utilizan notas o etiquetas editables como autoridad para vincular el impuesto.

Antes de desplegar: CI completo, respaldo cifrado reciente y restauración de comprobación aislada; después, aplicar únicamente esta migración y publicar el mismo commit verificado. No se debe desplegar el cliente Prisma nuevo antes de aplicar la migración.

## Verificación

Pruebas de regresión: bruto/impuesto/neto, porcentajes inválidos y cero, pendientes y reprogramación, cobros concurrentes, correcciones, cambio de cuenta, reversa completa, eliminación conjunta, aislamiento entre espacios, cancelación simultánea y rollback de una escritura interrumpida. También se verifica que los informes muestren el ingreso bruto y el gasto del impuesto.

Recorrido de navegador con datos ficticios: ingreso de 100.000, impuesto inicial 1,20 %, cambio a 0,60 % (neto 99.400), guardado pendiente sin cambio de saldo, acreditación al 1,20 % (aumento de saldo de 98.800), apertura del impuesto redirigida al ingreso, edición a bruto 200.000 con impuesto cero y desaparición del gasto vinculado. Se inspeccionaron capturas en escritorio y a 375 px, incluyendo controles y desglose. Ayuda y chatbot comparten el contenido actualizado.

## Reversión

No borrar columnas ni volver a una versión del motor que desconozca los cheques después de registrar operaciones nuevas. Ante un problema, deshabilitar la nueva carga conservando el manejo de acreditación, corrección y reversa; preparar una corrección compatible con los registros existentes. El respaldo no se restaura sobre producción salvo procedimiento de recuperación aprobado, para evitar perder operaciones posteriores.
