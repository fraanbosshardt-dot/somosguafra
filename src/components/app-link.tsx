"use client";
// Enlace de la app. No pre-carga todo lo que se ve en pantalla (eran unos 30 pedidos al servidor por pantalla):
// prepara la página recién cuando la persona va a tocarla (mouse encima, dedo apoyado o foco del teclado).
// "eager" es para los accesos de siempre, que conviene tener listos.
import NextLink from "next/link";
import { useState, type ComponentProps } from "react";

type Props = ComponentProps<typeof NextLink> & { eager?: boolean };

export default function AppLink({ eager = false, prefetch, onPointerEnter, onTouchStart, onFocus, ...rest }: Props) {
  const [ready, setReady] = useState(eager);
  const prepare = () => { if (!ready) setReady(true); };
  return (
    <NextLink
      {...rest}
      prefetch={prefetch ?? (ready ? null : false)}
      onPointerEnter={(e) => { prepare(); onPointerEnter?.(e); }}
      onTouchStart={(e) => { prepare(); onTouchStart?.(e); }}
      onFocus={(e) => { prepare(); onFocus?.(e); }}
    />
  );
}
