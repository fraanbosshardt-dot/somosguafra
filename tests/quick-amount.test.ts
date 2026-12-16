// Carga rápida: el teclado acepta coma para centavos y "000" para montos grandes.
import { describe, expect, it } from "vitest";
import { parseAmount } from "@/lib/money";
import { showAmount, typeAmount } from "@/lib/quick-amount";

const typeAll = (keys: string[]) => keys.reduce((a, k) => typeAmount(a, k), "");

describe("Importe de la carga rápida", () => {
  it("escribe enteros y 000", () => {
    expect(typeAll(["1", "5", "000"])).toBe("15000");
    expect(showAmount("15000")).toBe("15.000");
  });
  it("acepta coma y hasta 2 decimales", () => {
    expect(typeAll(["1", "2", "3", "4", ",", "5", "0", "9"])).toBe("1234,50");
    expect(showAmount("1234,50")).toBe("1.234,50");
    expect(typeAll([",", "5"])).toBe("0,5");
    expect(typeAll(["1", ",", ","])).toBe("1,");
  });
  it("000 después de la coma no pasa de 2 decimales", () => {
    expect(typeAll(["1", ",", "000"])).toBe("1,00");
  });
  it("borra de a una tecla y no deja ceros adelante", () => {
    expect(typeAll(["0", "0", "7"])).toBe("7");
    expect(typeAll(["1", ",", "5", "del", "del"])).toBe("1");
  });
  it("lo que se envía lo entiende el servidor", () => {
    expect(parseAmount("1234,5")?.toString()).toBe("1234.5");
    expect(parseAmount("15000")?.toString()).toBe("15000");
  });
});
