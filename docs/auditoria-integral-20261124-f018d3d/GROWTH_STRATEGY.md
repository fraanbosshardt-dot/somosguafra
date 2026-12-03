# Crecimiento, retención y comunicaciones

24/11/2026 · Propuestas pendientes de aprobación, sin campañas ni correos enviados.

## Estrategia inicial

Primero cerrar F01–F04, demostrar recuperación operativa y medir activación. Entrevistar5–10personas de dos perfiles: hogar con sueldo/cuotas e ingreso variable/productor. Usar datos ficticios en demo; no grabar finanzas personales sin consentimiento. La pregunta es si obtienen una decisión útil y vuelven, no si les gusta el color.

Distribución: herramientas/guías actuales orientadas a búsquedas útiles; videos cortos de tareas reales; alianzas educativas/contadores/cooperativas con condiciones transparentes. Sin compras de listas ni promesas de ahorro garantizado. Publicidad sólo con atribución y margen medidos, presupuesto y autorización explícitos.

## Embudo de trabajo

Visita→comprende resultado→demo→registro→correo→primera cuenta/movimiento→compromisos completos u omisión consciente→presupuesto/revisión→retorno7d→trial por necesidad→pago verificado. No obligar a activar todos los módulos ni bloquear Gratis con upsells persistentes.

Cada semana revisar un cuello: porcentaje de primera tarea completada, error principal, personas que volvieron y motivo de baja. Si llegan registros sin activación, mejorar orientación/carga/importación antes de comprar más tráfico. Métricas/formulación en [KPIs](METRICS_AND_KPIS.md).

## Correos actuales y capacidades

`lib/email.ts` permite welcome, verification, password, security, billing y support. `billing-mail.ts` usa outbox/idempotencia y suprime avisos obsoletos; `access-notices.ts` informa fin de acceso gratuito. Los textos/render comparten email-template. Inventario por finalidad:

| Tipo | Papel | Validación requerida |
|---|---|---|
| Bienvenida | Primer paso de uso | No enviar múltiples veces ni divulgar saldos |
| Verificar correo | Confirmar identidad/contacto | Caducidad, reenvío limitado y enlaces/código válidos |
| Recuperar contraseña/seguridad | Acceso y alertas | Uso único, caducidad y revocación |
| Autorización de suscripción | Contrato habilitado | No llamarlo pago aprobado si no existe cobro |
| Pago aprobado/rechazado | Estado financiero | Fuente API, importe/ciclo correctos, rechazo viejo suprimido |
| Cancelación/pausa | Cambio de renovación | Explicar acceso cubierto, no confundir checkout abandonado |
| Reembolso parcial/total/contracargo | Ajuste confirmado | No afirmar devolución ejecutada por recibir pedido |
| Fin de trial | Acceso próximo/vencido | Sin fingir cobro automático de un trial sin tarjeta |
| Soporte | Avisar respuesta y volver al mismo caso | No incluir notas internas; enlace privado no compartido |

No se comprobó entrega real/render en todos los clientes de correo durante esta auditoría. Cambios de plan/reactivación no tienen por qué tener otro email dedicado si un aviso financiero correcto ya comunica resultado; revisar dedupe antes de agregar mensajes. La renovación utiliza aviso de pago aprobado correspondiente, no asumir una plantilla distinta por cada nombre comercial.

## Marketing opcional propuesto

Actualmente se guardan preferencias tips/news/offers, pero sendEmail bloquea finalidades no transaccionales. F16: campañas no están activas por tener checkboxes. La decisión antigua de sólo transaccionales no se altera automáticamente: este documento propone opciones para aprobación explícita.

| Situación | Mensaje opcional | Ventana propuesta | Exclusión obligatoria |
|---|---|---|---|
| Registró, no primera cuenta | Una tarea y guía, no reproche |24–48h|Sin opt-in tips, cuenta eliminada/suspendida, tarea ya hecha|
| Configuración incompleta | Retomar paso pendiente u omitirlo |3–5d, máximo uno|No inferir sueldo ni mencionar saldos|
| Checkout abandonado | Enlace seguro a retomar misma solicitud |24h, uno|Sin opt-in offers, pago en curso, autorizado, ya pagó o canceló consentimiento|
| Trial con poco uso | Guía de función elegida |Día3–5|No inventar uso ni cambiar modelo sin tarjeta|
| Trial terminado | Valor/función y plan gratuito disponible |Tras aviso de servicio, con frecuencia acotada|Evitar duplicar aviso transaccional|
| Canceló renovación | Encuesta breve opcional |Una vez|No impedir baja ni fingir cobro pendiente|
| Venció y no volvió | Recordar datos conservados y mejora relevante |30d, una vez|Consentimiento vigente; no enviar a borrados|
| Novedad relevante | Función concreta y cómo usarla |Resumen mensual propuesto|No bombardear, topic/news opt-in|

Todo envío: reevaluar estado justo antes, clave de dedupe por usuario/evento, preferencia por finalidad, unsubscribe visible, supresión de rebote/queja y límite global. Nada de saldos/textos de movimientos/chat en email marketing ni plataformas de atribución. No reutilizar clave de recepción amplia para campañas sin necesidad.

## Chat, asesor y email importante

Chat automático: dudas de uso y conceptos; no tiene autoridad para acreditar pagos ni pedir claves. Humano en mismo caso: bugs, pago no reflejado, bajas, reembolsos, privacidad y reclamos. Email transaccional avisa respuesta o incidente; respuesta se realiza en panel y cliente vuelve al chat. Inbound aplazado F17, respetar decisión de mantener respuestas web.

Asesor/escalamiento interno: clasificación de motivo/prioridad/responsable y notas privadas; no presentar asesor financiero regulado si sólo es soporte. Pagos/seguridad/privacidad requieren verificación razonable de identidad antes de acciones sensibles y trazabilidad. Soporte ofrecido lunes a viernes9–17h Argentina; Pro respuesta1día hábil requiere medir capacidad real, no contar bot como humano.

## Experimentos y criterio de éxito

Propuesta A/B o secuencial con muestra suficiente: hero por segmento, onboarding por tarea, vista compacta de filtros y explicación Pro por beneficio. No declarar ganador con5clics. Guardar hipótesis, métrica principal, protección de retención/soporte, período y tamaño mínimo. Nunca experimentar con importes, permisos de pago o fricción de cancelación sin revisión técnica/legal y autorización.
