import { describe, it, expect } from "vitest";
import { checkEnv, findBadHtml, shouldSkip, maskId } from "./cf-ga-guard.mjs";

describe("cf-ga-guard", () => {
  it("fails when the GA ID is missing, empty or 'undefined'", () => {
    expect(checkEnv({})).toMatch(/empty/);
    expect(checkEnv({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "  " })).toMatch(/empty/);
    expect(checkEnv({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "undefined" })).toMatch(/empty/);
  });

  it("passes when the GA ID is set", () => {
    expect(checkEnv({ NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-TEST123" })).toBeNull();
  });

  it("detects undefined gtag in HTML", () => {
    const hits = findBadHtml([
      { file: "a.html", html: '<script src="https://www.googletagmanager.com/gtag/js?id=undefined">' },
      { file: "b.html", html: "gtag('config', 'undefined');" },
      { file: "c.html", html: "gtag/js?id=G-TEST123 gtag('config', 'G-TEST123')" },
    ]);
    expect(hits.map((h) => h.file)).toEqual(["a.html", "b.html"]);
  });

  it("skip flag only works on noindex preview builds", () => {
    expect(shouldSkip({}).skip).toBe(false);
    expect(shouldSkip({ TOOLPILOT_ALLOW_MISSING_GA: "1", TOOLPILOT_NOINDEX: "1" }).skip).toBe(true);
    expect(() => shouldSkip({ TOOLPILOT_ALLOW_MISSING_GA: "1" })).toThrow(/preview/);
  });

  it("never prints the full ID", () => {
    expect(maskId("G-ABCDEFG")).toBe("G-… (9 chars)");
    expect(maskId("G-ABCDEFG")).not.toContain("ABC");
  });
});
