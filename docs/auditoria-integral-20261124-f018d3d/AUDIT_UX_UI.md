# Auditoría UX/UI

24/11/2026 · `f018d3d` · Propuestas, sin rediseño aplicado.

## Branding que conservar

Fuente: `globals.css:14–22`, `layout.tsx`, `site-fonts.ts`, `brand.ts`, `logo-mark.tsx`. Verde principal claro #16493A, hover #0F3A2D, suave #DDEEE3; éxito #1E8E3E, error #C5221F. Oscuro: principal #8EC4A0, superficie suave #24392F, texto #CFE8D6. Tipografía de app Roboto; marca Fredoka; web pública añade Inter e Inter Tight. No sustituir logo ni mezclar nuevos verdes arbitrarios.

## Lo que se observó

Se capturaron 15 módulos principales en escritorio y 375px; Inicio en escritorio, 9 rutas complementarias en móvil; Movimientos adicional a320px. Se abrió editor de presupuesto, guías y formularios seleccionados de recurrentes/deudas/objetivos y detalle de flujo. Las 9 secciones de Configuración navegaron mediante selector, sin cambiar su marco. Capturas y snapshots ficticios: `.data/audit-integral-20261124/`.

No se detectó desbordamiento horizontal de documento en el sondeo de esas 15 pantallas a375px (scrollWidth360, viewport375 con barra). No acredita todas las filas con texto largo, traducciones, teclado virtual, Safari/iOS ni zoom200%. Full-page screenshots pueden ubicar barras fixed en medio de la imagen: no diagnosticar superposición real sólo por ese artefacto.

El chat de asesor ahora reemplaza el historial visual; cerrar/reabrir vuelve al inicio. La cruz está dentro del botón circular. Esas regresiones antiguas no se reprodujeron. Bot es automático y el traspaso al equipo se identifica.

## Propuesta por pantalla

| Pantalla | Mantener | Ajuste de usabilidad recomendado |
|---|---|---|
| Inicio | Cifra principal, composición y accesos de gasto/ingreso | Una acción principal y un aviso contextual; agrupar «Revisar datos» duplicado; pendientes antes que promociones. Explicar que disponible depende de lo cargado |
| Movimientos | Contenedor común mes/búsqueda/categoría y totales filtrados | Móvil: mes y resumen de filtros, desplegar filtros secundarios; lista visible antes. Etiqueta de búsqueda siempre visible, botón Aplicar coherente |
| Próximos | Pagos y cobros en mismo contexto, orden por fecha | Orden alfabético como alternativa, chips A pagar/A cobrar; candidatos duplicados con fuente y revisión. No eliminar automáticamente |
| Recurrentes | Nombre fuerte y edición separada | Crear nuevo en panel dedicado; tipo ingreso/gasto primero, filtrar categorías; cuenta/moneda próximas al importe. «Terminar futuras» explica efecto |
| Presupuestos | Límite/gastado/previsto/margen, editor plegado con presupuesto existente | Resolver F01 antes de cosmética. Mes junto al título; guía como ayuda secundaria. Pro mostrar funciones incluidas al cliente, no «Pro opcional» como publicidad |
| Objetivos | Simulador de aporte y edición | Aporte y Guardar como unidad, botón ancho en pantallas chicas; explicar ahorro anotado vs transferencia |
| Cuentas | Agrupar por tipo/moneda, conciliación | Mostrar fecha del saldo inicial, revisado/no revisado, nueva cuenta accesible y sin confundir con ingreso |
| Tarjetas | Separar compras/cuotas/resumen | Contexto de ciclo y moneda fijo; etiqueta «Pagar resumen» distingue compra. Ayuda de primer uso sólo al crear primera tarjeta |
| Deudas | Cuotas y saldo restante | Separar capital/financiación; CFT con supuestos. Confirmación de cancelar plan distinta de pagar cuota |
| Flujo | Resumen mensual y certeza | Detalle diario secundario, filtros compactos, leyenda de estimaciones y datos faltantes |
| Patrimonio | Caja, inversiones, bienes, deuda | Fecha de cotización y parcialidad; no sumar moneda sin tasa verificable |
| Informes | Comparación y drill-down | Mismo mes/moneda/filtros visibles en exportación; explicar diferencias con caja |
| Configuración | Selector móvil común con grupos | Orden actual cuenta→finanzas→plan/equipo es razonable; acciones peligrosas sólo en Tus datos y Seguridad, no mezcladas con guardar perfil |
| Ayuda | Búsqueda y temas | Artículo contextual desde cada pantalla; guías optativas y reabribles. Testear búsqueda con términos cotidianos |
| Chat | Inicio, Mis conversaciones y caso con código | No abrir caso viejo automáticamente; fechas breves, mensajes compactos, estado humano visible. Pedir email sólo al escalar si falta |

## Reglas visuales propuestas

- Escala consistente de espacios: 8px entre ícono/texto, 12–16px dentro de grupo, 24px entre bloques. Es una pauta propuesta, no una sustitución masiva de CSS.
- Título, explicación breve, acción principal, controles, resultado y detalle progresivo. Evitar varios avisos que expliquen lo mismo.
- Botones de guardar al pie del formulario correspondiente, feedback separado y role=status; nunca quedar adherido al botón anterior.
- No quitar foco de teclado para evitar un contorno feo. Foco neutral visible, sin relleno verde de búsqueda; hover, active y focus-visible diferenciados.
- Áreas táctiles frecuentes objetivo44px. El sondeo halló objetivos menores de24px en Próximos/Flujo: revisar también separación y excepciones antes de declarar incumplimiento.
- Texto largo debe envolver; importes conservan legibilidad con tabular-nums. Probar nombres de80 caracteres, email largo y cifra grande.

## Admin propuesto, sin sesión visual nueva

Inspección: `admin-sections.tsx`, `admin-ui.tsx`, páginas `admin/(panel)` y formularios de soporte. Mantener grupos Negocio/Atención/Operación. Bandeja con filas densas y paginación; detalle en dos vistas: «Conversación y respuesta» y «Responsable y estado». Mostrar origen Chat automático/Chat con equipo/Formulario como columna, no confundirlo con estado.

Cliente: resumen corto con pestañas Cuenta/Plan/Pagos/Soporte/Actividad; actividad paginada, detalles técnicos plegados. Evitar estirar tarjetas vacías a la altura de una lista larga. Finanzas separa cobrados/netos/acreditación de previsiones. Equipo y Ajustes no compiten con trabajo diario.

Al responder: responsable y reserva de edición visibles, historial en panel acotado, respuesta guardada editable antes de enviar, nota interna inequívoca. Estados Nuevo/En curso/Esperando cliente/Revisión interna/Resuelto/Cerrado. Caso esperando cliente puede recibir recordatorio y cierre por inactividad sólo con política aprobada; reclamos/pagos/privacidad no deben cerrarse sin atención. Mensaje nuevo reabre el mismo caso.

## Landing

Beneficio se entiende en el hero: saber disponible, reunir cuentas/cuotas. Demo sin registro favorece comprensión. F13: Ingresar desaparece en móvil; recuperar acceso compacto. F21: la comparación contra planillas/bancos debe describir ventajas propias verificables, no imposibilidad universal del competidor. No agregar reseñas, certificaciones ni usuarios ficticios.

Propuesta: hero breve y captura real etiquetada demo→tres beneficios→mini demo→precios claros→seguridad/FAQ. Agro puede quedar como segmento explícito, sin hacer parecer obligatorio cargar ventas de cereal. No usar «empresa argentina» como claim de landing, respetando preferencia del dueño.

## Validación antes de aprobar diseño

5 personas de perfiles distintos: cargar gasto, buscarlo, crear presupuesto, entender previsto vs gastado, encontrar baja y pedir soporte. Medir éxito sin ayuda/errores/tiempo; no afirmar «intuitivo» por opinión interna. Regresión visual desktop1280, móvil320/375/430, modo oscuro, zoom200%, nombres largos, vacío/lleno/error/carga y teclado virtual real. No se completaron todas estas combinaciones en esta auditoría.
