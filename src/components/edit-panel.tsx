"use client";

import { useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";

// The form is built the first time it opens (a list can have dozens) and then stays mounted,
// so a draft survives inspecting another item.
export function EditPanel({ title, label = "Editar", children }: { title: string; label?: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [used, setUsed] = useState(false);
  return <>
    <button type="button" className="btn sm" ref={trigger} onClick={() => { flushSync(() => setUsed(true)); dialog.current?.showModal(); }}>{label}</button>
    <dialog className="edit-panel" ref={dialog} aria-labelledby={id} onClose={() => trigger.current?.focus()}>
      <div className="edit-panel-head"><h2 id={id}>{title}</h2><button type="button" className="btn sm" onClick={() => dialog.current?.close()} aria-label={`Cerrar ${title}`}>Cerrar</button></div>
      <div className="edit-panel-content">{used && children}</div>
      <div className="edit-panel-footer"><button type="button" className="btn" onClick={() => dialog.current?.close()}>Volver a la lista</button></div>
    </dialog>
  </>;
}
