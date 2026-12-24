import { describe, it, expect } from "vitest";
import {
  averageCharMeasure,
  collapseWhitespace,
  fitText,
  measureText,
} from "../text-width";

// 1 unit per character. The ellipsis reserved on a truncated last line is 1 unit.
const perChar = (text: string) => Array.from(text).length;

describe("fitText", () => {
  it("keeps text that fits, including an exact fit", () => {
    expect(fitText("hello world", 20, 1, perChar)).toEqual({
      visible: "hello world",
      hidden: "",
      truncated: false,
    });
    expect(fitText("hello world", 11, 1, perChar).truncated).toBe(false);
  });

  it("truncates at a word boundary", () => {
    expect(fitText("hello wide world", 13, 1, perChar)).toEqual({
      visible: "hello wide",
      hidden: " world",
      truncated: true,
    });
  });

  it("reserves room for the ellipsis on the last line", () => {
    // "hello wide" is 10 units, so it fits alone but not with an ellipsis.
    expect(fitText("hello wide world", 10, 1, perChar).visible).toBe("hello");
  });

  it("fits more text on 2 lines than on 1", () => {
    const text = "aaaa bbbb cccc dddd eeee";
    expect(fitText(text, 10, 1, perChar).visible).toBe("aaaa bbbb");
    expect(fitText(text, 10, 2, perChar).visible).toBe("aaaa bbbb cccc dddd");
    expect(fitText("aaaa bbbb cccc dddd", 10, 2, perChar).truncated).toBe(false);
  });

  it("wraps by line, not by total width", () => {
    // 17 units in total, but only one 5-unit word fits on each 8-unit line.
    expect(fitText("aaaaa bbbbb ccccc", 8, 2, perChar)).toEqual({
      visible: "aaaaa bbbbb",
      hidden: " ccccc",
      truncated: true,
    });
  });

  it("handles an empty string", () => {
    const empty = { visible: "", hidden: "", truncated: false };
    expect(fitText("", 10, 1, perChar)).toEqual(empty);
    expect(fitText("", 0, 1, perChar)).toEqual(empty);
  });

  it("splits a single word that is longer than the space available", () => {
    expect(fitText("a".repeat(30), 10, 1, perChar)).toEqual({
      visible: "a".repeat(9),
      hidden: "a".repeat(21),
      truncated: true,
    });
    expect(fitText("a".repeat(30), 10, 2, perChar).visible).toBe("a".repeat(19));
    expect(fitText("a".repeat(20), 10, 2, perChar).truncated).toBe(false);
  });

  it("does not split a surrogate pair", () => {
    expect(fitText("😀".repeat(5), 3, 1, perChar).visible).toBe("😀😀");
  });

  it.each([0, -5, NaN])("hides everything when maxWidth is %s", (width) => {
    expect(fitText("hello", width, 2, perChar)).toEqual({
      visible: "",
      hidden: "hello",
      truncated: true,
    });
  });

  it("hides everything when no lines are allowed or no character fits", () => {
    expect(fitText("hello", 10, 0, perChar).visible).toBe("");
    expect(fitText("hello", 0.5, 2, perChar).visible).toBe("");
  });

  it("never loses or adds characters", () => {
    const text = "one three  fifteen sixteen-seventeen eighteen";
    for (let width = -1; width < 50; width++) {
      for (const lines of [1, 2, 3]) {
        const { visible, hidden, truncated } = fitText(text, width, lines, perChar);
        expect(visible + hidden).toBe(text);
        expect(truncated).toBe(hidden !== "");
      }
    }
  });
});

describe("width helpers", () => {
  it("rounds the measured width and skips measuring empty text", () => {
    expect(measureText("abc", () => 12.6)).toBe(13);
    expect(measureText("", () => 99)).toBe(0);
  });

  it("estimates from the character count when there is no real measurement", () => {
    expect(averageCharMeasure(20)("abcd")).toBe(40);
    expect(averageCharMeasure(20)("😀")).toBe(10);
  });

  it("collapses whitespace as rendered HTML does", () => {
    expect(collapseWhitespace("  a\n\n b\tc ")).toBe("a b c");
  });
});
