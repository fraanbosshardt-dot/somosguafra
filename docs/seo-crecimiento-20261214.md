# SEO, continuidad y crecimiento — 14/12/2026

## Cambios

- Objetivos conserva el aporte decimal y limita la fecha orientativa a 600 meses tanto en el resumen del servidor como en el simulador. El guardado reutiliza la validación existente de edición de objetivos.
- La demostración de cuotas distingue déficit previo de cuota excesiva y explicita sus supuestos.
- Las páginas públicas tienen vistas previas sociales propias; se conservan las imágenes existentes. Guías con artículos relacionados por tema, fuentes primarias cuando corresponden, autoría del equipo y fecha de actualización independiente de publicación. El sitemap usa solo fechas editoriales conocidas.
- Seis calculadoras conservan la función elegida mediante /empezar, una cookie técnica de una hora y una lista cerrada de destinos. No se trasladan importes. Se respeta la bienvenida, segundo factor y prioridad de invitaciones y contratación.
- /admin/crecimiento reutiliza registros de actividad y cobros existentes. Configuración de campañas en AppSetting; visitas y atribuciones consentidas en AuditLog. Sin migraciones ni tablas nuevas. Solo OWNER crea campañas o actualiza inversión; OWNER/VIEWER consultan. Soporte no tiene acceso comercial.
- Enlaces UTM por campaña, hasta 100. Primera campaña aceptada durante 30 días; consentimiento explícito, revocable en Cookies. No se escriben visitas antes de aceptar. Se guardan origen, identificador aleatorio y vínculo a un registro nuevo, no datos financieros del usuario. No hay píxeles ni envíos a plataformas publicitarias.
- Primera acción y retorno D7 usan los criterios existentes. Clientes pagos requieren cobro aprobado con saldo positivo tras devoluciones; no se incluyen pagos rechazados, pendientes ni Pro regalado. Se excluyen espacios internos y usuarios eliminados de conversiones.
- Inversión acumulada manual en ARS, costo por activado y CAC observado. No constituye contabilidad ni se duplica automáticamente en Finanzas. El CAC observado es parcial por consentimiento; no equivale al CAC completo de la empresa.
- Ayuda y chatbot comparten los nuevos temas en product-help. Privacidad y Cookies describen el funcionamiento real y la desactivación.

## Validaciones

- Suite local completa inicial: 776 pruebas aprobadas, 14 omitidas por condiciones del entorno; 16 controles de despliegue aprobados. Las pruebas posteriores cubren además el resumen del servidor, origen público, consulta de campañas y prioridad de rutas.
- Regresión focalizada final: 22 pruebas aprobadas en seo-growth-ux, growth-flow y feature-routing.
- TypeScript y compilación Next verificados. Smoke HTTP local aprobado.
- Pruebas visuales locales con datos ficticios: Crecimiento en escritorio y 390 px, formulario de campaña, inversión con coma decimal, Objetivos con centavos y límite de horizonte, continuidad calculadora → Presupuestos.
- No se ejecutaron cobros, reembolsos ni envíos de prueba a clientes reales.

## Fuentes externas consultadas

- BCRA: https://www.bcra.gob.ar/regimen-de-transparencia/
- BCRA: https://www.bcra.gob.ar/plazos-fijos-online/
- ARCA: https://www.afip.gov.ar/creditosyDebitos/
- Google: https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl

## Observaciones operativas

Search Console, informe actualizado al 10/12/2026: 27 URLs indexadas y 9 excluidas. Una rastreada sin indexar es manifest.webmanifest, recurso técnico que no se debe forzar a indexar. No se confunde cobertura con las 28 URLs del sitemap ni se garantiza indexación inmediata. Resend muestra entregados los dos avisos recientes de vencimiento de trial consultados; esto no verifica todas las plantillas. Marketing, recuperación de checkout e inactividad continúan sin campañas automáticas.

## Despliegue y reversión

Integrar solo con CI aprobada. El build productivo existente verifica migraciones sin aplicarlas; este release no requiere migración. Comprobar health, canonicals, OG, sitemap, restricciones privadas y redirección /empezar tras desplegar. Si falla, revertir el commit del release y desplegar la versión anterior: las claves growth.campaign y eventos growth quedan inactivos y no afectan saldos, planes ni cobros. No borrar datos como parte del rollback.

## Límites

No se reconstruye atribución histórica. Visitas aceptadas son identificadores de navegador, no personas verificadas. Registros sin permiso no se atribuyen. El reporte es acumulado por campaña. La revisión visual es de las pantallas modificadas, no una nueva auditoría exhaustiva de toda la app. Los resultados reales de indexación y conversión requieren tiempo y datos posteriores al despliegue.
