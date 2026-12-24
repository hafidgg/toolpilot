import { describe, it, expect } from "vitest";
import { checkMetaDescription, checkPageTitle } from "../seo-calculations";
import { countChars, metaWorkedExamples } from "../meta-description-examples";

describe("checkMetaDescription grading", () => {
  it("returns empty for no input", () => {
    expect(checkMetaDescription("").status).toBe("empty");
  });

  it("labels under 120 characters as a neutral 'short' suggestion, not a fault", () => {
    const r = checkMetaDescription("a".repeat(119));
    expect(r.status).toBe("short");
    expect(r.message).toMatch(/^Short: you may have room to add detail/);
    expect(r.message).toMatch(/no minimum/);
    expect(r.message).not.toMatch(/too short/i);
  });

  it("treats 120–155 as within the rule of thumb", () => {
    expect(checkMetaDescription("a".repeat(120)).status).toBe("good");
    expect(checkMetaDescription("a".repeat(155)).status).toBe("good");
  });

  it("flags over 155 as long, labelled a rule of thumb", () => {
    const r = checkMetaDescription("a".repeat(156));
    expect(r.status).toBe("long");
    expect(r.message).toMatch(/rule of thumb/);
  });

  it("counts code points, not UTF-16 units", () => {
    expect(checkMetaDescription("😀é").length).toBe(2);
  });
});

describe("checkPageTitle grading", () => {
  it("returns empty for no input", () => {
    expect(checkPageTitle("").status).toBe("empty");
  });

  it("treats 1–60 characters as within the rule of thumb", () => {
    expect(checkPageTitle("a").status).toBe("within");
    expect(checkPageTitle("a".repeat(60)).status).toBe("within");
  });

  it("flags over 60 as longer than the rule of thumb", () => {
    const r = checkPageTitle("a".repeat(61));
    expect(r.status).toBe("long");
    expect(r.message).toMatch(/rule of thumb/);
    expect(r.message).toMatch(/may be cut off/);
  });

  it("never calls a title short", () => {
    for (const n of [0, 1, 10, 60, 61]) {
      expect(checkPageTitle("a".repeat(n)).message).not.toMatch(/short/i);
    }
  });

  it("counts code points, not UTF-16 units", () => {
    expect(checkPageTitle("😀é").length).toBe(2);
  });
});

describe("worked examples on the tool page", () => {
  const counts = metaWorkedExamples.map((e) => ({
    title: countChars(e.title),
    description: countChars(e.description),
    status: checkMetaDescription(e.description).status,
  }));

  it("pins the computed character counts and grades", () => {
    expect(counts).toEqual([
      { title: 56, description: 133, status: "good" },
      { title: 53, description: 34, status: "short" },
      { title: 55, description: 187, status: "long" },
    ]);
  });
});
