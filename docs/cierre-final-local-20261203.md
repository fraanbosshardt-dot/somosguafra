# Cierre local — 03/12/2026

**Código y documentación preparados en local. Publicación retenida por el dueño.** Rama `fix/integridad-local-20261124`, HEAD `f018d3d7ce945f19dc384eb1b670605661f28750`; los cambios siguen sin commit. No se ejecutaron push, despliegues, migraciones remotas, cobros, reembolsos ni cancelaciones reales.

Este cierre complementa el [informe técnico consolidado](cierre-auditoria-local-20261202.md) y el [registro de observaciones visuales](revision-visual-local-20261203.md). Las frases «en curso» de sus checkpoints describen el momento de cada inspección; el estado vigente es el de este archivo.

## Resultado de aceptación local

Se corrigieron los defectos confirmados de esta pasada y se verificaron los escenarios descritos abajo. No quedaron correcciones de esos defectos pendientes de implementar. Esto **no certifica cada combinación posible de botones, estados, dispositivos y datos**, ni la configuración real de Mercado Pago, Vercel, Railway o Resend.

| Verificación del árbol actual | Resultado | Evidencia local |
|---|---|---|
| Suite completa de aplicación | **762/762 en 112 archivos**, cero fallos y omisiones; incluye pruebas con conexiones PostgreSQL independientes | `.data/dec03-close-full-suite.log`, 342,99 s |
| Política de despliegue | **16/16**, cero fallos u omisiones | Mismo log, segunda etapa de `npm test` |
| TypeScript independiente | Correcto | `.data/dec03-close-types.log` |
| Build optimizado del código actual | Compilación, tipos y generación de páginas correctos | `.data/dec03-visual-final-rebuild.log` |
| Arranque de la demo compilada | 26/26 respuestas autenticadas sin errores de render | `.data/dec03-close-demo.log` |
| Recorrido ampliado HTTP | 67/67 respuestas correctas, sin errores de render y con protección de caché privada | `.data/dec03-close-route-coverage.log`; no sumar a las 26 como pantallas distintas |
| Dependencias de producción | `npm audit --omit=dev`: cero vulnerabilidades conocidas informadas | `.data/dec03-close-dependency-audit.json`; no prueba ausencia de vulnerabilidades desconocidas |
| Integridad del diff | Sin errores de whitespace; avisos LF/CRLF conservados | `.data/dec03-close-diff-check.log` |

Entorno: Windows, Node 24.19, PostgreSQL portátil 16.16 en loopback para concurrencia y PGlite aislado para las demás integraciones. Base nueva de la suite: `guafra_close_20261203_0710_test`, con migraciones aplicadas exclusivamente ahí. El pipeline remoto Node 22/Linux no se ejecutó. No existe un comando lint configurado. Los avisos de deprecación de `pg` siguen documentados; no son fallos de estas pruebas ni validación de pg9.

## Correcciones adicionales de la revisión visual

| ID | Cambio y ubicación | Validación |
|---|---|---|
| V01 | Texto destructivo por tema, `src/app/globals.css:668` y tokens `--on-red` | Reobservado en editor móvil oscuro: texto oscuro legible sobre rojo claro. Contraste calculado 9,65:1; no se accionó borrar |
| V02 | Editar/corregir cuenta junto al saldo y antes del historial, `src/app/app/cuentas/[id]/page.tsx` | Cuenta con 254 movimientos, escritorio y móvil, editor abierto |
| V04 | Conservar `mode: card.mode` al editar tarjeta, `src/app/app/tarjetas/[id]/page.tsx:215` | Dos regresiones de render SIMPLE/DETAILED; tarjeta simple real de fixture vuelve a proponer simple |
| V05 | Próxima cuota comunica importe pendiente tras pagos parciales, `src/app/app/deudas/[id]/page.tsx:53` | Regresión 100−25=75; fixture visible 4.000−1.000=3.000. Cronograma original sin alterar |
| V07 | Comparador de meses apilado bajo 520px, `src/app/globals.css:1466` | Noviembre/Diciembre 2026 completos a 375px |
| V08 | Evitar aviso duplicado de reserva propia, `src/components/admin-conversation.tsx:114` | Tomar conversación, actualizar y observar un solo aviso; bloqueo del backend conservado |
| V10 | Ajuste de marca/acciones admin bajo 360px, `src/app/admin/(panel)/admin.css:226` | Marca completa y separada de Avisos/Salir a 320px |
| V11 | Contacto compacto móvil con motivo/descripción; campo `area` único para enviar, `src/app/contacto/contact-form.tsx` | Envío ficticio móvil genera código C-CDEHGA; misma consulta encontrada por código y motivo Alianzas en Consultas del sitio |
| V12 | Navegación legal envuelve en filas, `src/app/site.css:151` | Cookies seleccionada visible y todas las opciones accesibles sin desplazamiento lateral |
| V13 | Espacio para reordenar cuentas separado de moneda, `src/app/globals.css:1472` | Reobservado a 375px: moneda y tirador no se superponen |
| V14 | Título de acceso con ancho flexible y tamaño móvil, `src/app/nx.css:92,148` | Recuperación de contraseña vuelve a caber a 375px, con campos y acción legibles |

Contacto explica ahora que el correo avisa para continuar el caso en la web. No habilita recepción de respuestas por correo. Ayuda y chatbot ya describen la atención en el mismo caso y el horario aprobado; no se modificaron reglas comerciales ni condiciones legales por cambios cosméticos.

## Recorrido visual y funcional observado

Control nativo de Google Chrome, escritorio 1920 y 1280; móvil emulado 320/375/430, claro y oscuro en las muestras indicadas en el registro. Hubo interrupciones del control que se recuperaron; el recorrido no se sustituyó por resultados HTTP. Las capturas se observaron en las herramientas de la conversación; no se presentan como archivos PNG guardados.

- **Dinero y planificación:** Inicio, movimientos/filtros/buscador/alta/editor, cuentas/detalle/corrección, revisión del mes, próximos/lista/calendario, recurrentes, tarjetas simples/detalladas, deudas, flujo, presupuestos/guía/edición/gastos/previstos/traslado, objetivos, simulador, inversiones, patrimonio y Bienes, agro/estimación/stock, alertas e informes. Formularios y desplegables principales inspeccionados; no se guardaron ni borraron datos reales.
- **Tarjeta detallada:** compra ficticia 6.000 en seis cuotas guardada por interfaz. Próximo resumen 1.000, deuda 6.000 y disponible 44.000 sobre límite 50.000. Cuotas y confirmación de adelanto abiertas; se canceló el diálogo. Formularios de recurrentes, reintegros y fechas de cierre inspeccionados sin ejecutar esas operaciones.
- **Presupuesto:** límite 500.000, gastado 152.510, previsto 50.000, margen 297.490. Traslado local a diciembre guarda 797.490, bloquea repetición sobre destino configurado y no mueve saldos. Verificado el presupuesto de destino.
- **Acceso y configuración:** login anónimo escritorio/móvil, registro sin aceptar términos ni crear cuenta, recuperación sin enviar correo, cierre de sesión local, login ficticio Gratis y activación del trial. Trial informa 3/12→17/12, ausencia de contrato y vuelta a Gratis conservando datos. Perfil/Funciones/Compartir/Seguridad/Plan/Tus datos y áreas vinculadas recorridos. No se activó 2FA ni se cambió contraseña.
- **Admin:** las once secciones principales recorridas. Ficha de cliente con pestañas y clasificación; cobros y finanzas con vistas separadas; comunicaciones incluidas Novedades; sistema; actividad; equipo incluidas Sesiones; ajustes incluido Contacto y redes. No se publicaron anuncios ni se ampliaron permisos.
- **Atención:** Conversaciones y Consultas del sitio mantienen rutas/listas separadas; búsqueda por código funciona. Reserva y respuestas guardadas se preparan en el panel sin enviar mensajes humanos. Chatbot móvil: Inicio, respuesta automática, pantalla propia de derivación sin conversación detrás, cruz centrada, cierre/reapertura que vuelve a Inicio y conserva historial.
- **Público:** landing/menú/precios/footer, Contacto, Quiénes somos, Seguridad, Productores, Guías y artículo, Glosario/ancla, Novedades y cabeceras/navegación legales. Calculadoras de cuotas, préstamo, plazo fijo, 50/30/20, fondo de emergencia y conversor probadas con importes ficticios. Cotización local sintética; no validación externa de tasas ni revisión legal profesional.

## Qué sigue fuera de este cierre

| Elemento | Estado y motivo |
|---|---|
| GitHub, producción y migración remota | **Esperar autorización explícita del dueño.** Aplicar el [procedimiento de despliegue y rollback](despliegue-controlado-local-20261125.md), no publicar automáticamente |
| Mercado Pago de extremo a extremo | Aplazado por el dueño: sandbox de pagos, renovación, rechazo, baja, reembolso, contracargo y retorno. Los mocks y pruebas locales no lo reemplazan |
| Infraestructura efectiva y rendimiento bajo carga | Aplazado: región, pooler, scheduler, preview, p95, consumo y CWV de campo requieren entorno representativo. No se promete capacidad de 100.000 usuarios |
| Respaldo cloud, retención y PITR | Aplazado hasta planes/operación acordados. No comprar planes ni asumir recuperación cloud validada |
| Recepción de respuestas por correo | **Mantener chat**, según decisión explícita. Dominio/webhook/claves y prueba de recepción quedan para después |
| Nuevos modelos de datos | BTC con ocho decimales, reversión versionada de refinanciaciones/anticipos y reparación histórica necesitan diseño y autorización de datos específicos |
| Marketing | Sin campañas activadas; requiere alcance, consentimiento, bajas y límites aprobados. Las preferencias no autorizan envíos |
| Legal/fiscal | Revisión profesional y comprobantes externos fuera del alcance indicado por el dueño |
| Compatibilidad adicional | Safari/iPhone físico, zoom/teclado exhaustivo y cada combinación de formularios/roles/estados no están certificados por esta muestra de Chrome |

V03 (clic en toda la celda del calendario) queda como mejora opcional de interacción: el número selecciona correctamente el día y muestra sus eventos también en móvil. V06 (fecha de refinanciación heredada de cuota vencida) no demuestra un error: puede registrar una operación histórica; no se cambió esa política sin diseñarla. Traducir el estado técnico `approved` en Finanzas es una mejora editorial menor; no afecta importes, liberación ni conciliación.

## Preparación para la autorización de publicación

1. Revisar el diff completo, incluidos archivos nuevos, y seleccionar el commit autorizado; no incluir `.data`, credenciales ni fixtures.
2. Acordar respaldo/restauración y aplicar primero la migración aditiva `20261125000000_operation_receipts` si falta en destino. No ejecutar una restauración antigua sobre pagos nuevos.
3. Ejecutar CI del commit autorizado en su entorno y comprobar las configuraciones efectivas antes del despliegue.
4. Desplegar sólo con permiso y observar login, salud, permisos, presupuestos, soporte y conciliación. Ningún cobro real como prueba.
5. Revertir código si corresponde conservando tablas y recibos; seguir el procedimiento documentado. No borrar movimientos ni acuerdos para simular una reversión.

El trabajo local no autoriza su publicación. Las comprobaciones externas y evoluciones anteriores siguen explícitas; no se presentan como problemas corregidos ni como producción ya actualizada.
