import { expect, it } from "vitest";
import { publicCspObservation } from "../src/lib/public-csp";
it("does not alter deployed headers without an explicit build flag", () => {
  for (const value of [undefined, "", "false", "1"]) expect(publicCspObservation(value)).toEqual([]);
});
it("observes public scripts without weakening enforcement or collecting visitor data", () => {
  const rules = publicCspObservation("true");
  expect(rules.map(rule => rule.source)).toContain("/");
  expect(rules.every(rule => !rule.source.startsWith("/app") && !rule.source.startsWith("/admin"))).toBe(true);
  for (const rule of rules) {
    expect(rule.headers).toHaveLength(1);
    expect(rule.headers[0].key).toBe("Content-Security-Policy-Report-Only");
    expect(rule.headers[0].value).toContain("'sha256-");
    expect(rule.headers[0].value).not.toMatch(/unsafe-inline|report-uri|report-to|nonce-/);
  }
});
