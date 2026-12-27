import type { Metadata } from "next";
import { requireAppContext } from "@/lib/auth/app-context";
import { getDb } from "@/lib/db";
import { PageHead, Tabs, SettingsFrame } from "@/components/page";
import { ActionForm, Submit } from "@/components/forms";
import { createCategoryAction } from "@/app/actions/app";
import { CategoryData, CategoryDelete, CategoryEditor } from "./category-delete";
import { EditPanel } from "@/components/edit-panel";
import { ListSearch } from "@/components/list-search";
import { searchText } from "@/lib/search-text";

export const metadata: Metadata = { title: "Categorías" };

export default async function Categories({ searchParams }: { searchParams: Promise<{ tipo?: string; borrada?: string }> }) {
  const { workspace } = await requireAppContext();
  const sp = await searchParams;
  const kind = sp.tipo === "INCOME" ? "INCOME" : "EXPENSE";
  const db = getDb();
  const [cats, used] = await Promise.all([
    db.category.findMany({ where: { workspaceId: workspace.id, kind, archived: false }, orderBy: { name: "asc" } }),
    db.transaction.groupBy({ by: ["categoryId"], where: { workspaceId: workspace.id, categoryId: { not: null } }, _count: { _all: true } }),
  ]);
  const count = (id: string) => used.find((u) => u.categoryId === id)?._count._all ?? 0;
  const parents = cats.filter((c) => !c.parentId);
  return (
    <>
      <PageHead crumb="Configuración" title="Categorías" desc="Creá, cambiá el nombre, mové o borrá categorías. También podés crear una desde el formulario de un gasto o un ingreso." />
      <SettingsFrame current="categorias">
      <Tabs current={kind} items={[{ key: "EXPENSE", label: "Gastos", href: "/app/categorias" }, { key: "INCOME", label: "Ingresos", href: "/app/categorias?tipo=INCOME" }]} />
      {sp.borrada && <p className="notice g" role="status">Categoría borrada. Sus movimientos quedaron donde elegiste.</p>}
      {parents.length > 0 && <ListSearch scope="cat-list" placeholder="Buscar una categoría o subcategoría…" label="Buscar categorías" />}
      <CategoryData cats={cats.map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, n: count(c.id) }))}>
      <div className="grid g3" id="cat-list">
        {parents.map((p) => {
          const subs = cats.filter((c) => c.parentId === p.id);
          const n = count(p.id) + subs.reduce((t, s) => t + count(s.id), 0);
          return (
            <div className="card catc" key={p.id} data-q={searchText(p.name, ...subs.map((x) => x.name))}>
              <div className="chead" style={{ marginBottom: 8 }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}><span className="cav">{p.name.slice(0, 2)}</span><div style={{ minWidth: 0 }}><h3>{p.name}</h3><p className="sub">{subs.length ? `${subs.length} ${subs.length === 1 ? "subcategoría" : "subcategorías"}` : "Sin subcategorías"} · {n} {n === 1 ? "movimiento" : "movimientos"}</p></div></div>
              </div>
              {subs.length > 0 && <div className="chips">{subs.map((s) => <span className="tag" key={s.id}>{s.name}</span>)}</div>}
              <div className="cat-acts">
              <EditPanel title={`Editar ${p.name}`}>
                <CategoryEditor id={p.id} />
              </EditPanel>
              <EditPanel title={`Borrar categoría: ${p.name}`} label="Borrar…">
                <CategoryDelete id={p.id} kind={kind} />
              </EditPanel>
              </div>
            </div>
          );
        })}
      </div>
      </CategoryData>
      <div className="card">
        <details className="more"><summary>+ Nueva categoría</summary>
          <ActionForm action={createCategoryAction} style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 10, maxWidth: 520 }}>
            <input type="hidden" name="kind" value={kind} />
            <label className="field">Nombre<input name="name" placeholder="Ej.: Mascotas" /></label>
            <label className="field">Dentro de<select name="parentId" defaultValue=""><option value="">Ninguna (categoría principal)</option>{parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <div><Submit>Crear categoría</Submit></div>
          </ActionForm>
        </details>
      </div>
    </SettingsFrame>
    </>
  );
}
