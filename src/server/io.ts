import { lockWorkspace } from "./workspace-lock";
// Informes, exportación e importación de movimientos.
import { createHash } from "node:crypto";
import type { Db } from "./ledger";
import type { Prisma } from "@/generated/prisma/client";
import { assertMoneyPrecision, UserError } from "./ledger";
import { readXlsx, writeXlsx, type Cell } from "@/lib/xlsx";
import { dec, parseAmount, round2, ZERO } from "@/lib/money";
import { addMonths, fmtDateNum, parseDate, period } from "@/lib/dates";
import type Decimal from "decimal.js";
import { csvCell } from "@/lib/csv-cell";
import { exportRows as backupRows, exportPage } from "./export-rows";
export { csvCell } from "@/lib/csv-cell";

// ---------- Informes ----------

// accountId: solo los movimientos de esa cuenta (o tarjeta).
export async function categoryReport(db: Db, ws: string, currency: string, endPeriod: string, months = 6, accountId?: string | null) {
  const periods = Array.from({ length: months }, (_, i) => addMonths(endPeriod, i - months + 1));
  const [cats, tx] = await Promise.all([
    db.category.findMany({ where: { workspaceId: ws }, select: { id: true, name: true, parentId: true, kind: true } }),
    db.transaction.groupBy({ by: ["economicPeriod", "type", "direction", "categoryId"], where: { workspaceId: ws, currency, type: { in: ["INCOME", "EXPENSE", "DEBT_PAYMENT"] }, economicPeriod: { in: periods }, ...(accountId ? { accountId } : {}) }, _sum: { amount: true } }),
  ]);
  const top = new Map(cats.map((c) => [c.id, c.parentId ? cats.find((p) => p.id === c.parentId)?.name ?? c.name : c.name]));
  const grid = new Map<string, Map<string, Decimal>>();
  const totals = periods.map(() => ({ income: ZERO, expense: ZERO }));
  for (const t of tx) {
    const i = periods.indexOf(t.economicPeriod);
    const v = dec(t._sum.amount ?? 0);
    if (t.type === "INCOME") { totals[i].income = t.direction === "IN" ? totals[i].income.plus(v) : totals[i].income.minus(v); continue; }
    const signed = t.direction === "OUT" ? v : v.neg();
    totals[i].expense = totals[i].expense.plus(signed);
    const name = t.type === "DEBT_PAYMENT" ? "Deudas" : top.get(t.categoryId ?? "") ?? "Sin categoría";
    if (!grid.has(name)) grid.set(name, new Map());
    const row = grid.get(name)!;
    row.set(t.economicPeriod, (row.get(t.economicPeriod) ?? ZERO).plus(signed));
  }
  const rows = [...grid.entries()].map(([name, m]) => ({ name, values: periods.map((p) => m.get(p) ?? ZERO) })).sort((a, b) => b.values.reduce((s, v) => s.plus(v), ZERO).cmp(a.values.reduce((s, v) => s.plus(v), ZERO)));
  return { periods, rows, totals };
}

// ---------- Exportar ----------

// Un texto que empieza con =, +, @ o - (sin ser un número) Excel lo ejecuta como fórmula: se le antepone un apóstrofo.

const MOVE_HEAD = ["Fecha", "Concepto", "Tipo", "Corresponde a", "Cuenta", "Categoría", "Moneda", "Importe"];
const TYPE_ES: Record<string, string> = { INCOME: "Ingreso", EXPENSE: "Gasto", TRANSFER: "Transferencia", ADJUSTMENT: "Corrección de saldo", DEBT_PAYMENT: "Cuota de deuda", CARD_PAYMENT: "Pago de tarjeta", INVESTMENT: "Inversión", DEBT_DISBURSEMENT: "Préstamo recibido" };
export type MovementExportFilter = { from: string; to: string; currency: string; accountId?: string };
async function* movementRows(db: Prisma.TransactionClient, ws: string, filter?: MovementExportFilter) {
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.transaction.findMany({
      where: { workspaceId: ws, ...(filter ? { economicPeriod: { gte: filter.from, lte: filter.to }, currency: filter.currency, ...(filter.accountId ? { accountId: filter.accountId } : {}) } : {}) },
      select: { id: true, effectiveDate: true, description: true, type: true, economicPeriod: true, currency: true, amount: true, direction: true, account: { select: { name: true } }, category: { select: { name: true } } },
      orderBy: [{ effectiveDate: "asc" }, { id: "asc" }], take: 500,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const row of rows) yield row;
    if (rows.length < 500) return;
    cursor = rows[rows.length - 1].id;
  }
}

export async function exportMovementsCsv(db: Db, ws: string) {
  const lines = await db.$transaction(async tx => {
    const out: string[] = [];
    for await (const t of movementRows(tx, ws)) out.push([fmtDateNum(t.effectiveDate), t.description, t.type, t.economicPeriod, t.account.name, t.category?.name ?? "", t.currency, (t.direction === "IN" ? "" : "-") + dec(t.amount).toFixed(2).replace(".", ",")].map(csvCell).join(";"));
    return out;
  }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
  return "﻿" + [MOVE_HEAD.map(csvCell).join(";"), ...lines].join("\r\n");
}

// Excel de verdad (.xlsx): fechas como fecha y montos como número, listos para sumar o filtrar.
export async function exportMovementsXlsx(db: Db, ws: string, filter?: MovementExportFilter) {
  const rows = await db.$transaction(async tx => {
    const out: Cell[][] = [];
    for await (const t of movementRows(tx, ws, filter)) out.push([t.effectiveDate, t.description, TYPE_ES[t.type] ?? t.type, t.economicPeriod, t.account.name, t.category?.name ?? "", t.currency, (t.direction === "IN" ? 1 : -1) * Number(t.amount)]);
    return out;
  }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
  return writeXlsx("Movimientos", MOVE_HEAD, rows);
}

// ---------- Otros formatos de importación: Excel y OFX ----------
// Se pasan a CSV y siguen el mismo camino (columnas, duplicados y deshacer).

const toCsv = (rows: string[][]) => rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");

export function xlsxToCsv(buf: Buffer) {
  const rows = readXlsx(buf);
  if (rows.length < 2) throw new UserError("La planilla está vacía o solo tiene encabezados.");
  return toCsv(rows);
}

// OFX/QFX (lo exportan muchos bancos): cada <STMTTRN> trae fecha (DTPOSTED), importe (TRNAMT) y concepto (NAME o MEMO).
export function ofxToCsv(text: string) {
  const tag = (block: string, t: string) => block.match(new RegExp(`<${t}>([^<\r\n]*)`, "i"))?.[1]?.trim() ?? "";
  const rows: string[][] = [["Fecha", "Concepto", "Importe"]];
  for (const m of text.matchAll(/<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi)) {
    const b = m[1];
    const d = tag(b, "DTPOSTED").match(/^(\d{4})(\d{2})(\d{2})/);
    const amount = tag(b, "TRNAMT");
    if (!d || !amount) continue;
    const name = tag(b, "NAME"), memo = tag(b, "MEMO");
    rows.push([`${d[3]}/${d[2]}/${d[1]}`, [name, memo].filter(Boolean).join(" · ") || "Movimiento importado", amount]);
  }
  if (rows.length < 2) throw new UserError("No encontramos movimientos en el archivo OFX.");
  return toCsv(rows);
}

export async function exportBackup(db: Db, ws: string, includeBilling = false) {
  // Una instantánea para todos los módulos, aun si otra sesión los edita.
  // Se acotan las consultas principales; el JSON final y las relaciones de
  // cada entidad siguen en memoria. No es un backup operativo de la base.
  return db.$transaction(async tx => {
    const exportedAt = new Date().toISOString();
    const page = (cursor?: string) => exportPage(ws, cursor);
    const workspace = await tx.workspace.findUnique({ where: { id: ws } });
    const accounts = await backupRows(cursor => tx.account.findMany(page(cursor)));
    const categories = await backupRows(cursor => tx.category.findMany(page(cursor)));
    const transactions = await backupRows(cursor => tx.transaction.findMany(page(cursor)));
    const obligations = await backupRows(cursor => tx.obligation.findMany(page(cursor)));
    const rules = await backupRows(cursor => tx.recurringRule.findMany(page(cursor)));
    const debts = await backupRows(cursor => tx.debt.findMany({ ...page(cursor), include: { schedule: true } }));
    const cards = await backupRows(cursor => tx.creditCard.findMany({ ...page(cursor), include: { statements: true, plans: true, cycles: true, subscriptions: true } }));
    const budgets = await backupRows(cursor => tx.budget.findMany({ ...page(cursor), include: { lines: true } }));
    const goals = await backupRows(cursor => tx.goal.findMany({ ...page(cursor), include: { contributions: true } }));
    const investments = await backupRows(cursor => tx.investment.findMany({ ...page(cursor), include: { movements: true, valuations: true } }));
    const assets = await backupRows(cursor => tx.asset.findMany({ ...page(cursor), include: { valuations: true } }));
    const grain = await backupRows(cursor => tx.grainSale.findMany(page(cursor)));
    const scenarios = await backupRows(cursor => tx.scenario.findMany(page(cursor)));
    const grainStocks = await backupRows(cursor => tx.grainStock.findMany(page(cursor)));
    const manualRates = await backupRows(cursor => tx.exchangeRate.findMany(page(cursor)));
    const imports = await backupRows(cursor => tx.importBatch.findMany(page(cursor)));
    // La membresía de la ruta decide este permiso, nunca un parámetro del navegador.
    const subscription = includeBilling ? await tx.subscription.findUnique({ where: { workspaceId: ws } }) : null;
    const invoices = includeBilling ? await backupRows(cursor => tx.invoice.findMany(page(cursor))) : [];
    return JSON.stringify({ app: "somosguafra", version: 2, exportedAt, workspace, accounts, categories, transactions, obligations, rules, debts, cards, budgets, goals, investments, assets, grain, scenarios, grainStocks, manualRates, imports, subscription, invoices }, null, 2);
  }, { isolationLevel: "RepeatableRead", timeout: 60_000 });
}

// ---------- Importar CSV ----------

function csvRows(clean: string, delim: string, limit = Infinity): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (q) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n") { row.push(cell.trim()); if (row.some((c) => c)) rows.push(row); if (rows.length >= limit) return rows; row = []; cell = ""; }
    else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  const clean = text.replace(/^﻿/, "").replace(/\r/g, "");
  // Muchos bancos ponen antes un título (banco, cuenta, período): el encabezado es la primera fila con fecha e importe.
  const isHeader = (r: string[]) => { const k = r.map(guessColumn); return k.includes("fecha") && k.some((x) => x === "importe" || x === "credito" || x === "debito"); };
  const candidates = [";", "\t", ","];
  // Sólo se inspeccionan quince registros por candidato; las comillas y saltos
  // dentro de un campo no cuentan como separadores ni registros nuevos.
  const detected = candidates.find(d => csvRows(clean, d, 15).some(isHeader));
  const first = clean.split("\n").find(l => /[;\t,]/.test(l)) ?? "";
  const delim = detected ?? candidates.map(d => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows = csvRows(clean, delim);
  const h = Math.max(0, rows.slice(0, 15).findIndex(isHeader));
  return { headers: rows[h] ?? [], rows: rows.slice(h + 1) };
}

// Reconoce las columnas de bancos, planillas y el extracto de Mercado Pago (DATE, DESCRIPTION, NET_CREDIT_AMOUNT,
// NET_DEBIT_AMOUNT, TRANSACTION_NET_AMOUNT…). El saldo de cada fila se ignora.
export type ColumnKind = "fecha" | "concepto" | "importe" | "credito" | "debito" | "categoria" | "ignorar";
export function guessColumn(h: string): ColumnKind {
  const s = h.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (/saldo|balance/.test(s)) return "ignorar";
  if (/fech|date/.test(s)) return "fecha";
  if (/net_credit|credito|entrada/.test(s)) return "credito";
  if (/net_debit|debito|salida/.test(s)) return "debito";
  if (/concep|descr|detalle|memo|transaction_type|tipo de operacion/.test(s)) return "concepto";
  if (/import|monto|amount|valor|total/.test(s)) return "importe";
  if (/categ/.test(s)) return "categoria";
  return "ignorar";
}

export function autoMap(text: string): Record<number, ColumnKind> {
  const { headers } = parseCsv(text);
  return Object.fromEntries(headers.map((h, i) => [i, guessColumn(h)]));
}

export type ImportPreview = { ok: { date: Date; description: string; amount: Decimal; category: string; key: string; repeatedInFile?: boolean }[]; errors: { line: number; reason: string }[]; duplicates: number };

export async function previewImport(db: Pick<Db, "transaction" | "account">, ws: string, accountId: string, text: string, map: Record<number, string>): Promise<ImportPreview> {
  const account = await db.account.findFirst({ where: { id: accountId, workspaceId: ws, active: true, type: { notIn: ["CREDIT_CARD", "INVESTMENT"] } }, select: { currency: true } });
  if (!account) throw new UserError("Elegí una cuenta activa de dinero de este espacio.");
  const { rows } = parseCsv(text);
  if(rows.length>2000) throw new UserError("Revisá hasta 2.000 movimientos por archivo. Dividí el extracto en archivos más chicos.");
  const col = (k: string) => Number(Object.entries(map).find(([, v]) => v === k)?.[0] ?? -1);
  const [cf, cc, ci, ck, cin, cout] = [col("fecha"), col("concepto"), col("importe"), col("categoria"), col("credito"), col("debito")];
  // Entradas y salidas en columnas separadas (como Mercado Pago): el importe es entrada menos salida.
  const split = cin >= 0 || cout >= 0;
  if (cf < 0 || (ci < 0 && !split)) throw new UserError("Indicá qué columna es la fecha y cuál el importe.");
  const ok: ImportPreview["ok"] = [], errors: ImportPreview["errors"] = [];
  const occurrences = new Map<string,number>();
  rows.forEach((r, i) => {
    const date = parseDate(r[cf]);
    const amount = split ? (parseAmount(r[cin] || "0") ?? ZERO).minus(parseAmount(r[cout] || "0") ?? ZERO) : parseAmount(r[ci]);
    if (!date) return errors.push({ line: i + 2, reason: "Fecha inválida (dd/mm/aaaa)" });
    if (amount?.isZero()) return; // filas sin movimiento (saldo inicial, totales)
    if (!amount) return errors.push({ line: i + 2, reason: "Importe inválido" });
    try { assertMoneyPrecision(amount, account.currency); }
    catch (e) { if (!(e instanceof UserError)) throw e; return errors.push({ line: i + 2, reason: e.message }); }
    const description = (cc >= 0 ? r[cc] : "") || "Movimiento importado";
    const key = "imp:" + createHash("sha256").update(`${accountId}|${date.toISOString()}|${amount.toFixed(2)}|${description}`).digest("hex").slice(0, 32);
    const occurrence=(occurrences.get(key)??0)+1;occurrences.set(key,occurrence);
    ok.push({ date, description, amount, category: ck >= 0 ? r[ck] ?? "" : "", key:occurrence===1?key:`${key}:occ:${occurrence}`, repeatedInFile:occurrence>1 });
  });
  const existing = await db.transaction.findMany({ where: { workspaceId: ws, idempotencyKey: { in: ok.map((o) => o.key) } }, select: { idempotencyKey: true } });
  const dup = new Set(existing.map((e) => e.idempotencyKey));
  let duplicates = 0;
  const unique = ok.filter(o => { if (dup.has(o.key)) { duplicates++; return false; } dup.add(o.key); return true; });
  return { ok: unique, errors, duplicates };
}

export async function applyImport(db: Db, ws: string, accountId: string, fileName: string, preview: ImportPreview, userId?: string, review?: {text:string;map:Record<number,string>;fingerprint:string;assisted:boolean;excluded:string[]}) {
  if (!preview.ok.length) throw new UserError("No hay movimientos nuevos para importar.");
  return db.$transaction(async tx => {
    await lockWorkspace(tx, ws);
    const account = await tx.account.findFirst({where:{id:accountId,workspaceId:ws,active:true,type:{notIn:["CREDIT_CARD","INVESTMENT"]}}});
    if(!account) throw new UserError("Elegí una cuenta activa de dinero de este espacio.");
    let checked = preview;
    if(review) {
      const {importFingerprint,importMatches,selectedImport} = await import("./import-review");
      const fresh = await previewImport(tx,ws,accountId,review.text,review.map);
      const matches = review.assisted ? await importMatches(tx,ws,accountId,fresh) : [];
      if(importFingerprint(accountId,review.text,fresh,matches)!==review.fingerprint) throw new UserError("El archivo, la cuenta o sus coincidencias cambiaron. Tocá Revisar archivo antes de confirmar.");
      checked=selectedImport(fresh,review.excluded);
    }
    if(!checked.ok.length || checked.ok.length>2000) throw new UserError("Elegí entre 1 y 2.000 movimientos nuevos por archivo.");
    const cats = await tx.category.findMany({ where: { workspaceId: ws, archived: false } });
    const batch = await tx.importBatch.create({ data: { workspaceId: ws, source: "csv", fileName, rows: 0 } });
    const data: Prisma.TransactionCreateManyInput[] = checked.ok.map(r => {
      assertMoneyPrecision(r.amount, account.currency);
      const kind = r.amount.gt(0) ? "INCOME" : "EXPENSE";
      const cat = cats.find(c => c.kind === kind && c.name.toLowerCase() === r.category.toLowerCase());
      const description=r.description.trim();
      const rounded=round2(r.amount);
      if(!description || !rounded.isFinite() || rounded.isZero() || rounded.abs().gte("10000000000000000") || !Number.isFinite(r.date.getTime())) throw new UserError("Revisá el concepto, el importe y la fecha de cada fila.");
      return {workspaceId:ws,accountId,type:kind,direction:kind==="INCOME"?"IN":"OUT",amount:rounded.abs().toFixed(2),currency:account.currency,description,categoryId:cat?.id??null,effectiveDate:r.date,economicPeriod:period(r.date),idempotencyKey:r.key,notes:`import:${batch.id}`,createdById:userId??null};
    });
    const {count:rows}=await tx.transaction.createMany({data,skipDuplicates:true});
    if (!rows) throw new UserError("Estos movimientos ya estaban cargados. Volvé a revisar el archivo.");
    return tx.importBatch.update({ where: { id: batch.id }, data: { rows } });
  }, { timeout: 60_000 });
}

// Revertir una importación completa sin tocar el resto.
export async function revertImport(db: Db, ws: string, batchId: string) {
  const b = await db.importBatch.findFirst({ where: { id: batchId, workspaceId: ws } });
  if (!b) throw new UserError("No encontramos esa importación.");
  if (b.status === "REVERTED") throw new UserError("Ya fue revertida.");
  await db.$transaction(async (tx) => {
    await lockWorkspace(tx, ws);
    await tx.transaction.deleteMany({ where: { workspaceId: ws, notes: `import:${b.id}` } });
    await tx.importBatch.update({ where: { id: b.id }, data: { status: "REVERTED" } });
  });
}
