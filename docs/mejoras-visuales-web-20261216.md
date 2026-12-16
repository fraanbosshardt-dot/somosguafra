# Mejoras visuales de la web pública — 16/12/2026

Revisión visual de somosguafra.com en compu (1024, 1120 y 1280 px) y en celular (375 px).
Solo cambia la parte pública. No toca la base de datos, los pagos ni la app por dentro.

## Cambios

1. **Menú de arriba**: los enlaces ya no se parten en dos renglones. Desde 1100 px para abajo aparece el menú ≡
   (antes era desde 900 px y entre 900 y 1100 los textos se partían).
2. **Botón flotante del chat**: el pie de página tiene espacio abajo, así el botón ya no tapa
   "Somos Guafra no es un banco ni da asesoramiento financiero".
3. **Sección de funciones con pestañas**: se agregó un velo oscuro detrás del título y del texto,
   y los celulares del fondo quedan un poco más apagados. Así el texto se lee bien aunque pase un celular por atrás.
   (La pestaña marcada y el texto ya venían del mismo estado; el desfase que se veía era la animación).
4. **Tarjetas de "Tus datos, cuidados como corresponde"**: van 4 en fila, 2+2 o 1 por renglón según el ancho.
   Antes quedaban 3 arriba y 1 suelta abajo.
5. **Calculadora "¿Cuánto te queda?"**: las barras van de $50 en $50. Así los números iniciales ($ 612.900 y $ 428.650,
   que dan los $ 184.250 de la portada) ya no saltan al tocarlas. Los topes bajaron a $ 2.000.000 y $ 1.500.000,
   para que los valores comunes no queden apretados a la izquierda.
6. **Página 404**: queda centrada, con el logo, botones "Ir al inicio" y "Ver herramientas gratis", y un enlace a contacto.

Revisado y sin cambios: el celular de ejemplo de la portada pasa por debajo del menú flotante al bajar,
que es lo esperable con un menú fijo; no se superpone en la carga inicial.

## Validación

- `tsc --noEmit` sin errores.
- `npm test` (Vitest + política de despliegue).
- Revisión en el navegador local (base PGlite) en 375, 832, 1024 y 1120 px: el menú no se desborda,
  las tarjetas se acomodan, la calculadora muestra los mismos valores que la barra, el 404 se ve bien y no hay errores en la consola.

## Cómo volver atrás

Revertir el commit. Solo hay cambios de CSS y de componentes de la parte pública; no hay migraciones.
