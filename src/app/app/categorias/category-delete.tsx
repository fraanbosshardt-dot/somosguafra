"use client";
// Borrar una categoría. La lista de destinos se manda una sola vez para toda la pantalla y se arma al abrir el panel.
import { createContext, useContext, type ReactNode } from "react";
import { ActionForm } from "@/components/forms";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteCategoryAction } from "@/app/actions/app";
import { CategoryEdit } from "./category-edit";

type Cat = { id: string; name: string; parentId: string | null; n: number };
const Cats = createContext<Cat[]>([]);
export function CategoryData({ cats, children }: { cats: Cat[]; children: ReactNode }) {
  return <Cats.Provider value={cats}>{children}</Cats.Provider>;
}

export function CategoryEditor({ id }: { id: string }) {
  const cats = useContext(Cats), self = cats.find((c) => c.id === id)!, subs = cats.filter((c) => c.parentId === id);
  return <CategoryEdit items={[{ ...self, hasChildren: subs.length > 0 }, ...subs.map((x) => ({ ...x, hasChildren: false }))]} parents={cats.filter((c) => !c.parentId)} />;
}

export function CategoryDelete({ id, kind }: { id: string; kind: string }) {
  const cats = useContext(Cats), self = cats.find((c) => c.id === id)!, subs = cats.filter((c) => c.parentId === id);
  const others = cats.filter((c) => c.id !== id && c.parentId !== id);
  return (
    <ActionForm action={deleteCategoryAction} style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 10 }}>
      <input type="hidden" name="kind" value={kind} />
      <label className="field">Qué querés borrar<select name="id" defaultValue={id}>
        <option value={id}>{subs.length ? `${self.name} y sus subcategorías` : self.name}</option>
        {subs.map((s) => <option key={s.id} value={s.id}>Solo {s.name} ({s.n})</option>)}
      </select></label>
      <label className="field">Sus movimientos pasan a<select name="moveTo" defaultValue="">
        <option value="">Sin categoría</option>
        {others.filter((o) => !o.parentId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        {others.filter((o) => o.parentId).map((o) => <option key={o.id} value={o.id}>{cats.find((x) => x.id === o.parentId)?.name} › {o.name}</option>)}
      </select></label>
      <p className="sub" style={{ margin: 0 }}>Nada se pierde: los movimientos, pagos y presupuestos de esta categoría quedan en la que elijas.</p>
      <div><ConfirmSubmit className="btn danger" question={`¿Borrar ${self.name}?`} yes="Sí, borrar">Borrar</ConfirmSubmit></div>
    </ActionForm>
  );
}
