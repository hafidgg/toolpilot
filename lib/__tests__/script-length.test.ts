import { describe, expect, it } from "vitest";
import {
  countScriptWords,
  estimateScriptLength,
  formatDuration,
  isValidPace,
} from "../script-length";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const fits = (r: ReturnType<typeof estimateScriptLength>, id: string) =>
  r.limits.find((l) => l.id === id)!.fits;

describe("countScriptWords", () => {
  it("returns 0 for empty input", () => {
    expect(countScriptWords("")).toBe(0);
    expect(countScriptWords("", false)).toBe(0);
  });

  it("returns 0 for whitespace only", () => {
    expect(countScriptWords("   \n\t  \n ")).toBe(0);
    expect(countScriptWords("   \n\t  ", false)).toBe(0);
  });

  it("counts English words and ignores punctuation", () => {
    expect(countScriptWords("Hello, world! This is   a test.")).toBe(6);
  });

  it("counts numbers as words", () => {
    expect(countScriptWords("We sold 1,000 units in 2024 at 3.5 dollars")).toBe(9);
    expect(countScriptWords("42")).toBe(1);
  });

  it("splits Chinese, Japanese and Thai text without spaces into several words", () => {
    expect(countScriptWords("我今天去学校学习中文")).toBeGreaterThan(1);
    expect(countScriptWords("私は毎日日本語を勉強します")).toBeGreaterThan(1);
    expect(countScriptWords("ฉันชอบกินข้าวผัดมาก")).toBeGreaterThan(1);
  });

  it("whitespace fallback treats an unspaced CJK run as one word", () => {
    expect(countScriptWords("我今天去学校学习中文", false)).toBe(1);
  });

  it("handles very long text", () => {
    expect(countScriptWords(words(100_000))).toBe(100_000);
  });
});

describe("isValidPace", () => {
  it("rejects 0, negative and NaN", () => {
    expect(isValidPace(0)).toBe(false);
    expect(isValidPace(-150)).toBe(false);
    expect(isValidPace(NaN)).toBe(false);
    expect(isValidPace(Infinity)).toBe(false);
    expect(isValidPace(150)).toBe(true);
  });
});

describe("estimateScriptLength", () => {
  it("returns zero time for empty input", () => {
    const r = estimateScriptLength({ text: "", wpm: 150 });
    expect(r.words).toBe(0);
    expect(r.totalSeconds).toBe(0);
    expect(r.valid).toBe(true);
  });

  it.each([0, -10, NaN])("marks pace %s invalid and fits nothing", (wpm) => {
    const r = estimateScriptLength({ text: words(100), wpm });
    expect(r.valid).toBe(false);
    expect(r.totalSeconds).toBe(0);
    expect(r.limits.every((l) => !l.fits)).toBe(true);
  });

  it("applies the formula: 450 words at 150 wpm is 3:00", () => {
    const r = estimateScriptLength({ text: words(450), wpm: 150 });
    expect(r.totalSeconds).toBe(180);
    expect(formatDuration(r.totalSeconds)).toBe("3:00");
  });

  it("adds pauses: 4 × 2 s takes 450 words at 150 wpm to 3:08", () => {
    const r = estimateScriptLength({ text: words(450), wpm: 150, pauses: 4, pauseSeconds: 2 });
    expect(r.pauseSeconds).toBe(8);
    expect(r.totalSeconds).toBe(188);
    expect(fits(r, "youtube-shorts")).toBe(false);
  });

  it("treats 0 pauses, 0 seconds and negative values as no pause time", () => {
    expect(estimateScriptLength({ text: words(150), wpm: 150, pauses: 0, pauseSeconds: 5 }).totalSeconds).toBe(60);
    expect(estimateScriptLength({ text: words(150), wpm: 150, pauses: 3, pauseSeconds: 0 }).totalSeconds).toBe(60);
    expect(estimateScriptLength({ text: words(150), wpm: 150, pauses: -3, pauseSeconds: 2 }).totalSeconds).toBe(60);
    expect(estimateScriptLength({ text: words(150), wpm: 150, pauses: NaN, pauseSeconds: 2 }).totalSeconds).toBe(60);
  });

  it("worked example 2: 1,800 words at 130 wpm is 13:51 and fits the default upload limit", () => {
    const r = estimateScriptLength({ text: words(1800), wpm: 130 });
    expect(formatDuration(r.totalSeconds)).toBe("13:51");
    expect(fits(r, "youtube-shorts")).toBe(false);
    expect(fits(r, "youtube-default-upload")).toBe(true);
  });

  describe("3:00 Shorts boundary uses the displayed, rounded seconds", () => {
    it("exactly 180 s fits", () => {
      const r = estimateScriptLength({ text: words(180), wpm: 60 });
      expect(r.totalSeconds).toBe(180);
      expect(fits(r, "youtube-shorts")).toBe(true);
    });

    it("181 s does not fit", () => {
      const r = estimateScriptLength({ text: words(181), wpm: 60 });
      expect(r.totalSeconds).toBe(181);
      expect(fits(r, "youtube-shorts")).toBe(false);
    });

    it("180.4 s rounds to 3:00 and fits", () => {
      const r = estimateScriptLength({ text: words(451), wpm: 150 });
      expect(formatDuration(r.totalSeconds)).toBe("3:00");
      expect(fits(r, "youtube-shorts")).toBe(true);
    });

    it("180.8 s rounds to 3:01 and does not fit", () => {
      const r = estimateScriptLength({ text: words(452), wpm: 150 });
      expect(formatDuration(r.totalSeconds)).toBe("3:01");
      expect(fits(r, "youtube-shorts")).toBe(false);
    });
  });

  it("checks very long text against the 12-hour duration limit", () => {
    const r = estimateScriptLength({ text: words(100_000), wpm: 130 });
    expect(r.totalSeconds).toBe(46154);
    expect(formatDuration(r.totalSeconds)).toBe("12:49:14");
    expect(fits(r, "youtube-max-duration")).toBe(false);
  });
});

describe("formatDuration", () => {
  it("formats m:ss and h:mm:ss", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(59)).toBe("0:59");
    expect(formatDuration(905)).toBe("15:05");
    expect(formatDuration(3600)).toBe("1:00:00");
  });
});
