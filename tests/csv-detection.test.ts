import { expect, it } from "vitest";
import { autoMap, parseCsv } from "@/server/io";
it("detecta el separador del encabezado aunque el banco anteponga un título con comas", () => {
  const text = "Cuenta, pesos argentinos\nFecha;Concepto;Importe\n01/11/2026;Compra;100,25";
  expect(parseCsv(text)).toEqual({ headers: ["Fecha", "Concepto", "Importe"], rows: [["01/11/2026", "Compra", "100,25"]] });
  expect(autoMap(text)).toEqual({ 0: "fecha", 1: "concepto", 2: "importe" });
});
it("los separadores dentro de un encabezado entre comillas no cambian el formato", () => {
  const text = '"Fecha";"Concepto, detalle, nota, extra";"Importe"\n"01/11/2026";"Compra; hogar";"-123,45"';
  expect(parseCsv(text)).toEqual({ headers: ["Fecha", "Concepto, detalle, nota, extra", "Importe"], rows: [["01/11/2026", "Compra; hogar", "-123,45"]] });
});
it("conserva tabulaciones, líneas dentro de campos y comillas escapadas", () => {
  const text = 'Título; sin datos\nFecha\tConcepto\tImporte\n01/11/2026\t"Dos\nlíneas y ""comillas"""\t100';
  expect(parseCsv(text)).toEqual({ headers: ["Fecha", "Concepto", "Importe"], rows: [["01/11/2026", 'Dos\nlíneas y "comillas"', "100"]] });
});
it("mantiene el resultado vacío y el formato habitual con coma", () => {
  expect(parseCsv("")).toEqual({ headers: [], rows: [] });
  expect(parseCsv('Fecha,Concepto,Importe\n01/11/2026,"Compra, hogar",100').rows).toEqual([["01/11/2026", "Compra, hogar", "100"]]);
});
