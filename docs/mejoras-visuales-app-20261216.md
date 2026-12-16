# Mejoras visuales de la app — 16/12/2026

Revisión de la app por dentro (compu y celular). Solo cambian pantallas y textos; no hay migraciones ni cambios de cálculo.

## Cambios

1. **Menú de tu cuenta**: antes "Cerrar sesión" y "Cerrar" estaban juntos y era fácil tocar el equivocado.
   Ahora se cierra con una ✕ arriba y abajo queda un solo botón "Cerrar sesión", en rojo suave.
2. **Chat Guafra**: dentro de la app se abre desde el ícono de la cabecera también en la compu.
   El botón flotante ya no aparece en la app, así no tapa montos ni los botones de "Para confirmar".
   En la web pública sigue igual.
3. **Flujo de caja en el celular**: quedan Mes y Saldo final; el resultado del mes va chiquito abajo del saldo.
   Antes el saldo final quedaba cortado y había que deslizar la tabla.
4. **Carga rápida con centavos**: el teclado tiene coma ("1.234,50"). "000" sigue estando y borrar pasó al lado del importe.
   En la compu también se puede tipear coma o punto. La lógica está en `src/lib/quick-amount.ts`, con pruebas.
5. **Tarjetas y Deudas vacías**: muestran un mensaje corto y el botón "+ Nueva…", en vez de arrancar con todo el formulario abierto.
6. **Aviso "No te alcanza"**: dice el plazo con fecha ("en los próximos 10 días (hasta el 26 dic)") y aclara que Inicio
   mira hasta el próximo cobro, por eso el número puede ser otro.
7. **Fondo detrás del menú lateral y paneles**: más oscuro en modo oscuro, para que se note que el menú está encima.

## Validación

- `tsc --noEmit` sin errores.
- `npm test`, más `tests/quick-amount.test.ts` (nuevo).
- Revisado en local (PGlite con `scripts/seed-demo.mts`) en 375, 800 y 1366 px: menú de cuenta, carga rápida con coma,
  flujo en el celular, Tarjetas/Deudas vacías y el chat abriéndose desde la cabecera en la compu.

## Cómo volver atrás

Revertir el commit. No hay migraciones.
