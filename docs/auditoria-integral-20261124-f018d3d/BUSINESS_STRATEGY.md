# Negocio, monetización y costos

24/11/2026 · Diagnóstico de producto, hipótesis comerciales sin resultados inventados.

## Propuesta de valor

Guafra reúne caja, compromisos, cuotas, presupuestos y proyección. Diferenciación útil: «entender con cuánto llego», pesos/dólares y compromisos que se repiten, sin claves bancarias. Agro añade ingreso estacional/estimado; puede ser segmento valioso, pero no debe confundir al usuario general. Validar dos mensajes por segmento antes de ampliar funcionalidades.

No hay evidencia suficiente aquí para afirmar product-market fit, rentabilidad, demanda, valuación o crecimiento potencial cuantificado. La cantidad de funciones no demuestra disposición a pagar.

## Comparación competitiva con fuentes primarias

| Alternativa | Hecho verificado | Implicación para Guafra |
|---|---|---|
| [YNAB](https://www.ynab.com/pricing) | Página consultada: USD109/año o14,99/mes, trial34d sin tarjeta en web | Compite por método/hábito y educación, no sólo número de funciones. No trasladar precio ni promesas de ahorro a Argentina |
| [Wallet de BudgetBakers](https://budgetbakers.com/en/products/wallet/) | Tracking/presupuestos/pagos planificados/multimoneda; Gratis manual y Premium con automatización | Guafra no debe prometer sincronización bancaria que no tiene; competir con previsión y facilidad. No se verificó compatibilidad bancaria argentina ni precio regional |
| Planillas | Sustituto configurable y familiar, requiere mantenimiento propio | Ofrecer importación/revisión y casos claros; evitar afirmar que no pueden proyectar |
| Apps bancarias/billeteras | Sustitutos parciales para consultar sus movimientos | No decir que ninguna tiene avisos/proyección; enfatizar organización conjunta de compromisos cargados por usuario |

Precios externos son observación del24/11, no garantía futura. No se ejecutaron compras ni se importaron datos en competidores.

## Gratis y Pro

Conservar Gratis útil: cuentas/movimientos/pagos, presupuestos/objetivos con límites razonables, exportCSV y seguridad. No poner seguridad, corrección de datos ni cancelación detrás de pago. Catálogo real: `plan-features.ts`; evitar otra matriz divergente de planes.

Pro debe vender ahorro de trabajo y anticipación: escenarios, proyección larga/diaria, informes comparativos, importación avanzada/PDF revisable, compartir y Agro. A muchas personas les basta1año; no asumir que cinco años es motivo suficiente para pagar. Mostrar resultado del caso de uso y no veinte bullets iguales.

Mantener trial14d sin tarjeta y freemium. Mostrar precio/frecuencia/primer cobro, renovación y baja antes de autorizar. Retomar solicitud compatible y no reiniciar checkout por abandono. Regalos/referidos conservan cobertura y no deben modificar una suscripción paga de manera opaca.

## Funciones nuevas: priorizar por beneficio, no por moda

| Prioridad | Gratis | Pro | Dependencia / criterio |
|---|---|---|---|
| Primera | Mejores vacíos, carga rápida y orientación contextual | Explicar valor de escenarios/informes existentes | F01–F04 corregidos; tareas completadas sin ayuda |
| Después | Revisión guiada del mes con progreso y enlaces al error | Comparación de escenarios guardados más clara, consolidación familiar con permisos | No duplicar revisión/escenarios que ya existen; mejorar descubrimiento |
| Investigación | Duplicados como candidatos seguros, con fuente y confirmación | Conciliación asistida de extractos con cambios revisables | Nunca deduplicar por nombre ni aplicar IA sin consentimiento |
| Sólo si hay demanda | Recordatorios configurables dentro de app | Alertas de escenario/compromiso, reglas avanzadas de revisión | Medir uso/reducción de trabajo, privacidad y costos |

No sumar banco automático, chatbot de IA financiera, asesoría de inversiones, afiliados o contabilidad fiscal completa ahora: coste, seguridad y obligaciones requieren validación separada. Bot actual puede resolver uso y derivar; no decidir reembolsos, cobros ni recomendaciones financieras personales.

## Finanzas de la empresa

`company-finance.ts` usa18d de referencia, comisión cotizada3,55% y total estimado4,30%; `payment-finance.ts` prioriza net_received_amount, fee_details y money_release_date/status del PSP. El ejemplo dado por el dueño, cobro7499/neto7176,54, coincide con4,30% redondeado. 3,55%×1,21=4,2955%; no afirmar que todo pago tiene exactamente la misma tasa o neto. El neto real informado prevalece.

Separar en dashboard: vendido/autorizado, cobrado bruto, reversión, comisiones/neto conocido, estimaciones marcadas, liberado y por acreditar. No llamar a un pago autorizado ingreso cobrado ni usar18d como certificación de dinero disponible. Proveedor puede incluir retenciones/ajustes. Facturas fiscales se gestionan fuera del alcance solicitado por el dueño; comprobante MP no se rotula como factura propia automáticamente.

## Costos y punto de equilibrio

No se verificaron planes/cargos reales de Vercel, Railway, Resend, almacenamiento o monitoreo; no se inventa factura ni se presupone que Gratis sirve indefinidamente para explotación comercial. Inventariar gasto fijo, variable, límites, IVA/impuestos y soporte. Contratación de planes requiere aprobación aparte.

Margen mensual por cliente = ingreso neto cobrado atribuible − costos variables PSP/email/infra/soporte/refund. No restar comisión dos veces si ya se parte del neto. Break-even = costos fijos / margen de contribución, redondeando clientes hacia arriba. Ejemplo puramente ilustrativo: fijoARS100.000 y contribuciónARS6.000→17clientes; no es costo ni objetivo real de Guafra.

Anual paga caja antes, pero servicio y MRR se distribuyen en12meses. Descuento anual reduce ingreso por mes y expone período mayor de soporte; medir retención/margen antes de aumentarlo. Evitar extrapolar LTV de una cohorte pequeña.

100/1.000/10.000/100.000 cuentas requieren escenarios de actividad, almacenamiento, envíos y concurrencia, no sólo multiplicar usuarios por precio. Ver [rendimiento](AUDIT_PERFORMANCE.md). Primero medir coste por activado y cliente pago, luego ampliar infraestructura. No justificar una reconstrucción por un número hipotético.
