# Roadmap e implementación controlada

24/11/2026 · Propuesta, **no autorización para ejecutar**. Prioridades y horas en [hallazgos](BUGS_AND_ISSUES.md). Una jornada8h; estimaciones requieren ajustar al alcance aprobado.

## P0 / P1 / P2 / P3

P0: no se confirmó incidente crítico nuevo que obligue a intervención inmediata. Si se observa cobro real sin cobertura, datos cruzados o pérdida de DB, activar incidente, preservar evidencia sin secretos y detener sólo el camino afectado con autorización; no borrar ni reembolsar automáticamente.

P1: F01 moneda presupuesto, F02 precisión monetaria, F04 cupón/contrato, F05 advisory compatible, F06 aislamiento de preview y F07 recuperación. F03 validación de recurrencia es P2 por alcance demostrado, pero es simple y conviene incluirla con integridad. Ningún fix debe cambiar datos existentes silenciosamente.

P2: pruebas multipool F12, jobs/queries/pools F08–F10, CSP F11, UI/targets F13–F15, seguimiento de intentos F18, rendimiento F19 y revisión operativa/legal F20. P3: campañas opt-in F16, inbound sólo si se decide F17 y mensajes/comparación F21.

## Plan por tiempo

| Etapa | Trabajo | Esfuerzo orientativo | Dependencias y éxito |
|---|---|---|---|
| Primeras24h tras aprobación | Repro tests F01–F04; acordar moneda histórica, precisión y política cupón; revisar aislamiento de preview |8h diagnóstico/diseño/tests, no prometer todos fixes en1día|Dueño aprueba reglas; pruebas fallan por causa correcta antes de fix|
| Primera semana | Correcciones pequeñas F01–F03; reserva de cupón F04 con regresión; actualización compatible F05; CI multipool |40–64h según alcance|Entorno aislado, sin cobros reales. Misma cobertura válida y cero divergencia nueva en mocks|
| Primer mes | Separación entornos F06, restore F07, observabilidad/medición, UX enfocada y performance justificada |60–100h adicionales|Plan cloud/accesos aprobados; restore medido, tareas usables y p95/CWV con baseline|
| Hasta90d | Cohortes/embudo, educación/SEO, pruebas de capacidad y funciones justificadas por uso |Capacidad semanal y presupuesto por acordar|Activación/retención reales; no ampliar sin métrica ni gastar sin autorización|

No sumar horas de todas las filas como precio cerrado: varias comparten componentes y otras requieren decisión comercial/proveedor. Backup cloud y servicios pagos antes diferidos no se contratan por este informe.

## Decisiones del dueño antes de implementar

1. Moneda presupuesto: mantener histórica con selector/aviso, o permitir varios por mes/moneda. Recomiendo mantener explícita la original y no convertir automático.
2. Cripto: rechazar precisión no soportada temporalmente o desarrollar soporte completo. Recomiendo protección explícita primero, sin borrar posiciones actuales.
3. Cupón: honrar precio de checkout válido y reservar uso con vencimiento. Si se disputa cupón, el ledger de un pago real igual debe registrarse y abrir caso; no esconder dinero ni iniciar otro cobro.
4. Expiración: distinguir intención comercial y contrato remoto.24h incompleto y7d cierre comercial son propuesta, no baja automática del PSP.
5. Marketing/inbound: decidir si seguir sólo transaccionales y chat o activar nuevos canales con opt-in y límites. No se da por aprobado.

## Rama y pruebas

Crear rama dedicada por bloque desde commit revisado, conservar cambios ajenos y PRs pequeños. Tests de regresión por invariantes, no snapshots que sólo copien implementación. Incluir: moneda histórica, precisión al guardar/formatear/exportar, referencia ajena y categoría de tipo correcto, última unidad de cupón concurrente, webhook repetido/demorado, compra con trial y cambio mensual/anual.

Validaciones: typecheck, suite, PostgreSQL16 con pools independientes, build aislado y check-build; UI320/375/430/1280, modo oscuro, teclado/zoom y datos largos. E2E PSP sólo sandbox disponible y autorizado; jamás compensar su ausencia cobrando dinero real.

## Checklist de despliegue — futuro

- Aprobación explícita del diff, reglas comerciales y publicación.
- Preview sin secretos ni DB productiva; migración revisada con prueba sobre copia ficticia compatible.
- Backup verificable y capacidad de restaurar; RPO/RTO aceptados.
- Tests completos y contratos de webhook; no fuga de tokens en logs/artefactos.
- Documentar migración expand/contract; app anterior y nueva compatibles durante transición.
- Actualizar ayuda/chat/legal sólo donde cambie comportamiento, sin promesas no implementadas.
- Desplegar, observar health/operaciones, errores y colas; smoke con fixture segura, sin cobros reales.
- Revisar que pending/trial/autorizado/paid/concesión no se mezclen y que precio/ciclo se conserven.

## Rollback — futuro

Conservar deployment anterior y commit exacto. Si cambio sólo UI/lógica compatible: rollback de aplicación y observar jobs/webhooks en curso. Si migración es aditiva, no borrar columna/tablas en rollback. Si cambia semántica financiera, flags/compensación auditada y revisión de eventos; no ejecutar UPDATE masivo para «volver estados». Restauración de DB es último recurso con ventana de pérdida declarada, autorización y conciliación posterior con PSP. Nunca restaurar copia antigua encima de pagos nuevos sin plan de reconciliación.

## Validación pendiente que no bloquea entregar diagnóstico

Admin visual con sesión de pruebas; Safari/iOS/teclado real y zoom200%; E2E Mercado Pago; inbox real de correo; restore nuevo; scheduler/planes/secretos cloud; Search Console/CWV; carga representativa y revisión jurídica. Mantenerlos como tareas abiertas con responsable y evidencia requerida. No llamar «todo probado» al completar sólo build.
