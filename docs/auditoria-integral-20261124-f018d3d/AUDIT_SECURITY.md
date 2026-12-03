# Seguridad, privacidad y operación

24/11/2026 · `f018d3d` · Revisión no destructiva; no certificación ni pentest integral.

## Controles constatados

| Control | Evidencia | Alcance |
|---|---|---|
| Contraseñas | `lib/auth/password.ts`: scrypt N32768,r8,p1, sal aleatoria16bytes y timingSafeEqual | Implementación y tests; no prueba de credenciales reales |
| Sesiones | `auth/session.ts`: token aleatorio guardado como hash, HttpOnly/Secure prod/SameSiteLax, expiración/revocación | DB vuelve a validar usuario suspendido/eliminado y segundo factor |
| Google | `auth/google.ts`: código+PKCE, state/nonce, JWKS oficial, RS256 y aud/iss/exp/iat/email_verified | Inspección/tests; no login real Google nuevo |
| Recuperación | `password-reset.ts`: lock de usuario, consumo único, caducidad, revoca otros tokens/sesiones | Transaccional y pruebas |
| Segundo factor | TOTP/secretos cifrados y recovery codes, consume con controles | Código/tests; almacenamiento de clave cloud no verificado |
| Fuerza bruta | `security-limits.ts`: límites distribuidos con DB/locks e identidades hasheadas | Dos pruebas multipool locales faltantes F12; no ausencia de rate limit |
| Autorización | `requireWritableWorkspace`, OWNER/EDITOR/VIEWER y canUse backend; actions modules/app importan alias writable | UI no es autoridad; F03 es validación de referencia, no prueba de bypass general |
| Admin | Sesión separada de8h, Google+allowlist/roles reconsultados, cookie /admin, permisos/audit | No sesión real admin en esta revisión |
| SQL | Prisma y SQL parametrizado; `search.ts` usa queryRawUnsafe con SQL fijo y parámetros $1/$2 | Nombre Unsafe no prueba inyección; texto de usuario no concatena SQL en ese servicio |
| SSRF | `push-endpoint.ts` permite HTTPS y proveedores conocidos; MP URL fija/redirect:error | No endpoint libre a servidores internos observado en estas rutas |
| Webhooks | MP HMAC, timestamp, comprobación API; Resend Svix cuando se habilita | No secreto ni configuración PSP productiva inspeccionados |
| Cabeceras | HSTS, nosniff, frame DENY, permisos limitados; CSP nonce en privadas | Pública permite unsafe-inline: F11 |
| Archivos | ServerActions límite6MB; PDF con worker, timeout15s y límite de complejidad | PDF hostil exhaustivo no ejecutado; no prometer detección de malware universal |
| Export | `io.ts:csvCell` escapa prefijos de fórmula y comillas | Probar variantes con espacios y hojas reales en regresión; no asumir CSV arbitrario seguro por inspección |
| Offline | `public/sw.js`: assets y página offline, APIs/páginas financieras sin cache de contenido | Assets no equivalen a cifrado de la DB; push genérico no incluye finanzas en payload |
| Logs | `diagnostics.ts` limita tipos/códigos; probe PSP no expone cuerpos/claves | Revisar también logs de proveedor/infraestructura; no se exportaron |

## Hallazgos y nivel real

- F03: se acepta referencia de cuenta ajena en recurrencia. No es FK relacional ni permitió mover dinero o leer saldo ajeno en la reproducción. Corregir servicio como defensa de integridad; revisar todos los IDs externos con misma pauta.
- F05: advisory high real en árbol de herramientas Prisma, effect3.20.0. No se demostró alcanzabilidad desde HTTP de Guafra. [Advisory primario](https://github.com/advisories/GHSA-7589-6fvf-x4pw). Corregir compatible, sin downgrade automático.
- F06/F07: separación de entornos y recuperación no quedan garantizadas por build/backup puntual. Son riesgos de datos altos, no incidentes nuevos constatados.
- F11: CSP pública más débil es hardening pendiente, no XSS confirmado.
- No se encontraron pruebas suficientes para afirmar SQLi, RCE, robo de sesiones o lectura de finanzas cruzadas. Tampoco se certifica su ausencia.

## Multi-tenant

El aislamiento principal es de aplicación mediante workspaceId, permisos y validación de pertenencia. No se constató una política RLS activa que sustituya esos controles. Recomendación concreta: matriz de contratos para cada mutación con usuario propio, otro espacio, VIEWER, EDITOR sin Pro, OWNER, suspendido, token vencido e invitación ajena; testear servicios y rutas, no sólo ocultar botones.

Revisar accountId/categoryId/goalId/cardId/debtId/obligationId/contactId por conjunto, evitando validar unos en actions y otros sólo en servicio. No convertir la recomendación en migración RLS general sin análisis de pools, transacciones y mantenimiento.

## CSRF, XSS y enlaces

Las Server Actions cuentan con comportamiento de origen de Next, cookies Lax y autenticación propia. Las APIs mutadoras deben conservar su control explícito de origen/roles cuando no sean webhooks. Revisar cada excepción con pruebas de contrato antes de ampliar CORS. CSP no reemplaza escape de React ni saneamiento; structured data debe escapar «<». Los enlaces privados de soporte son credenciales portadoras: no compartirlos en analytics/logs y mantener no-referrer/noindex.

No se realizaron solicitudes agresivas, payloads destructivos ni intentos de acceso a IDs reales. Las pruebas locales usaron usuarios ficticios y red PSP interceptada.

## Privacidad y consumidor en Argentina

`content/legal.ts` ya distingue baja/renovación/reembolso, proveedores externos, chat sin IA externa, correos opcionales, exportación y supresión. Términos/privacidad/reembolsos/cookies/arrepentimiento respondieron200 con canonical propio. Es un buen punto de partida, no validación jurídica.

La [Ley25.326 vigente](https://www.argentina.gob.ar/normativa/nacional/ley-25326-64790/actualizacion) establece obligaciones de información, seguridad y derechos sobre los datos. La AAIP describe [derechos y reclamos](https://www.argentina.gob.ar/aaip/datospersonales/derechos) y [transferencias internacionales](https://www.argentina.gob.ar/transferencias-internacionales). Tener hosting afuera requiere examinar base legal/garantías y contratos, no sólo nombrar proveedores.

Para bajas/arrepentimiento, considerar normativa actual y no limitarse a una guía de2020: [Disposición954/2025](https://www.argentina.gob.ar/normativa/nacional/norma-417152) y [Disposición3/2026](https://www.argentina.gob.ar/normativa/nacional/disposici%C3%B3n-3-2026-423007/texto). Esta última permite mecanismos razonables exclusivamente para identidad/seguridad. Revisar profesionalmente ubicación/acceso al botón, constancia y tiempos de respuesta. No afirmar incumplimiento concluyente por tener enlace en footer sin analizar regulación completa.

F20: armar matriz dato/finalidad/proveedor/país/retención/acceso; documentar DPA y atención de derechos; probar borrado/anonimización preservando ledger comercial necesario. No se solicitaron CUIT, claves fiscales ni datos privados; emisión de comprobantes queda fuera de implementación por decisión previa del dueño. Comprobante de pago del PSP no debe anunciarse automáticamente como factura fiscal propia.

## Monitoreo y recuperación propuestos

Ya existen `operations.ts`, health público, endpoint protegido de operaciones y workflow salud. Consultar su ejecución real en revisión operativa posterior; no afirmar que falta todo el monitoreo. Alertar: conciliación>45min, acuerdo sin sync>2h, cancelación sin confirmar>5min, correos>60min/inciertos, pagos aprobados sin cobertura y múltiples contratos autorizados. Estos umbrales ya aparecen en código; validar alertas sin cobros.

Añadir si falta evidencia: tasa500/latencia, error de login agregado, restore drill, saturación DB, supresión de correos y pérdida de programación. Rotación de secretos y acceso mínimo por entorno; no crear credenciales durante la auditoría. RPO/RTO propuestos24h/4h para etapa inicial sujetos a aceptación y recursos; no confundirlos con SLA actual.
