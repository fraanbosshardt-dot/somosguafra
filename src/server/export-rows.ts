// Consultas principales acotadas. El archivo final y las relaciones anidadas
// todavía ocupan memoria; el dueño de la exportación aporta la transacción.
export async function exportRows<T extends { id: string }>(read: (cursor?: string) => Promise<T[]>) {
  const all: T[] = [];
  let cursor: string | undefined;
  for (;;) {
    const rows = await read(cursor);
    all.push(...rows);
    if (rows.length < 500) return all;
    cursor = rows[rows.length - 1].id;
  }
}

export const exportPage = (workspaceId: string, cursor?: string) => ({
  where: { workspaceId }, orderBy: { id: "asc" as const }, take: 500,
  ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
});
