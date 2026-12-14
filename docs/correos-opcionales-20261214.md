# Correos opcionales — 14/12/2026

## Alcance habilitado

1. Ayuda para empezar: cuenta verificada, permiso nuevo para consejos, espacio propio no interno y bienvenida pendiente; después de 24 horas y durante los primeros 14 días de la cuenta.
2. Primer uso: permiso nuevo para consejos, bienvenida terminada hace al menos 48 horas, sin movimientos en espacios propios; durante los primeros 30 días de la cuenta.
3. Novedades: el dueño publica una novedad y la programa expresamente desde Comunicaciones → Correos opcionales. Solo publicaciones recientes (7 días), hasta cinco programaciones en 7 días. No hay envío automático de todas las publicaciones ni importación de listas de contactos.

No se habilitan ofertas, inactividad, regreso de cancelados ni recuperación de checkout. No se insertan saldos, importes o conceptos personales en los textos.

## Consentimiento y bajas

Se reutiliza CommunicationPreference. La versión nueva 2026-12-14-optional-v1 exige una elección nueva: los permisos históricos no activan envíos. Registro por correo ofrece dos casillas opcionales desmarcadas, independientes de aceptar términos. En Google y cuentas existentes, se eligen en Configuración → Perfil y preferencias. Ofertas no se recoge ni se envía.

Se reutilizan el enlace firmado y el POST de baja existentes. Cada opcional tiene baja visible, List-Unsubscribe y List-Unsubscribe-Post. Visitar el enlace no da de baja por sí solo; la página pide confirmar. El POST de un clic sí la aplica. No afecta avisos de seguridad, verificación, pagos o soporte.

Se vuelven a comprobar cuenta, destinatario, consentimiento y estado de uso inmediatamente antes del despacho. Una baja suprime la cola pendiente. Como en cualquier proveedor, no se puede retirar un correo ya aceptado o en tránsito.

## Frecuencia, cola y proveedor

- Máximo un opcional por persona cada siete días entre los tres tipos.
- Tope inicial global de diez intentos de despacho por día, incluidos reintentos, para no consumir sin límite la cuota del proveedor. No equivale a garantizar diez entregas.
- Solo lunes a viernes, de 9 a 17 h de Argentina; no se afirma un calendario de feriados.
- Cada ayuda se deduplica una vez por usuario. Una novedad se deduplica por usuario y publicación.
- EmailOutbox y EmailCampaign existentes; no hay tablas nuevas ni migraciones.
- El drenaje transaccional excluye marketing. El transporte transaccional continúa rechazando propósitos de marketing: el opcional tiene un camino separado que exige sus controles.
- Reintentos con la misma clave y cuerpo. Ventana máxima automática de 20 horas para respetar la idempotencia de Resend; luego entrega incierta para revisión, sin generar otra clave.
- Lease global y claims por fila para evitar trabajadores simultáneos y duplicados.
- Una pausa general conserva pendientes; el estado se revalida al reanudar. Una novedad eliminada, un consentimiento retirado o una ayuda obsoleta no se envían. Las novedades expiran siete días después de programarse; respetar frecuencia y presupuesto puede dejar destinatarios sin envío.

La ejecución se agrega al controlador de mantenimiento existente, después de finanzas y soporte y con presupuesto de tiempo acotado. No cambia horarios ni autenticación de cron y no duplica el programador. En producción se observó una ejecución financiera reciente (hace cinco minutos) antes del release. El resultado de conciliación financiera no se convierte en error por una falla del opcional. El monitor de atrasos transaccionales excluye marketing; los pendientes e inciertos opcionales se ven en Comunicaciones.

## Gestión

Comunicaciones → Correos opcionales permite pausar todo, habilitar consejos y novedades por separado, ver permisos vigentes/cola/aceptados/suprimidos/inciertos, revisar una novedad y programarla una vez. Solo OWNER modifica o programa. VIEWER puede consultar; no se amplían permisos de soporte.

Los contadores de aceptados indican aceptación por Resend, no entrega en bandeja. No se agregan píxeles de apertura ni seguimiento de clics.

Ayuda y chatbot usan el tema compartido optional-emails. Privacidad explica la finalidad, el consentimiento nuevo, la frecuencia y la baja.

## Validación y despliegue

Pruebas de integración con PostgreSQL local ficticio y transporte simulado: consentimiento nuevo/viejo, no verificados, internos, cambios de estado y correo, bajas, reintentos idénticos, concurrencia, frecuencia semanal, tope diario, pausa, novedad eliminada, programación duplicada, avance del lote y separación de alertas financieras. Las pruebas no enviaron correos reales a clientes.

TypeScript, build y smoke HTTP locales verificados. Revisión visual de las tres plantillas y de panel/preferencias en escritorio y 390 px; se probó guardar preferencias, pausa/reanudación y programación con datos ficticios. La suite completa del PR debe aprobar antes de integrar. No se afirma una prueba de entrega real de los nuevos opcionales en una casilla externa.

## Reversión

Primero pausar desde Comunicaciones. Antes de volver a una versión anterior del drenaje, suprimir reversiblemente solo EmailOutbox con purpose=marketing, sentAt=null y estado queued/sending para que esas filas no ocupen la cola de la versión anterior. Nunca tocar las filas de pagos, seguridad o soporte. Luego revertir el commit. Conservar historial y consentimientos; la versión anterior no habilita marketing por su transporte transaccional.

## Referencia del proveedor

https://resend.com/pricing — la API de correos admite mensajes opcionales con consentimiento y baja propia; consume su cuota de envíos. No se contrata ni cambia un plan de Resend.
