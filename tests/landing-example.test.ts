// El ejemplo de la portada tiene que cerrar: un visitante puede sumar los números y compararlos entre pantallas.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");
const ars = (n: number) => "$ " + n.toLocaleString("es-AR");
const home = read("app/page.tsx"), demo = read("components/landing-demo.tsx"), month = read("components/landing-month.tsx");
const sky = read("components/landing-sky.tsx"), auth = read("components/brand.tsx");

const cash = 955650, visa = 312500, rent = 420000, power = 38900, salary = 1250000, days = 22;
const owed = visa + rent + power, left = cash - owed;

it("lo que queda y el monto por día coinciden en todas las pantallas", () => {
  expect(left).toBe(184250);
  for (const f of [home, sky, auth]) expect(f).toContain(ars(left));
  expect(home.match(/Podés gastar (\$ [\d.]+) por día/g)).toEqual(Array(2).fill(`Podés gastar ${ars(Math.round(left / days))} por día`));
  expect((Date.UTC(2026, 11, 1) - Date.UTC(2026, 10, 9)) / 864e5).toBe(days);
  expect(demo).toContain(`useState(${cash})`);
  expect(demo).toContain(`useState(${owed})`);
  expect(demo).toContain(`useState(${days})`);
  expect(auth).toContain(ars(cash));
  expect(auth).toContain(ars(owed));
});

it("la Visa, las cuotas y el sueldo tienen un solo importe", () => {
  for (const f of [home, sky]) expect(f).toContain(`Visa · ${ars(visa)}`);
  expect(month).toContain(`Visa cerró · ${ars(visa)}`);
  expect(month).toContain(`left: ${salary - owed}`);
  const items = [...home.matchAll(/<b>\d+\/\d+<\/b><\/span><span>[^<]+<\/span><b>\$ ([\d.]+)/g)].map((m) => Number(m[1].replace(/\./g, "")));
  expect(items).toHaveLength(3);
  expect(items.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(visa);
  expect(sky).toContain("Heladera · Visa");
});
