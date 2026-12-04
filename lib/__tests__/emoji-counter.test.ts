import { describe, expect, it } from "vitest";
import { countEmojis, extractEmojis, formatEmojiSummary } from "../content-calculations";

// Only long-established emoji (Unicode 12 or earlier) so results don't depend on
// how new the runtime's Unicode data is. Escapes keep invisible characters explicit.
const THUMBS_MEDIUM = "\u{1F44D}\u{1F3FD}"; // 👍🏽
const WOMAN_TECH_MEDIUM = "\u{1F469}\u{1F3FD}‍\u{1F4BB}"; // 👩🏽‍💻
const FAMILY = "\u{1F468}‍\u{1F469}‍\u{1F467}"; // 👨‍👩‍👧
const FLAG_FR = "\u{1F1EB}\u{1F1F7}"; // 🇫🇷
const RAINBOW_FLAG = "\u{1F3F3}️‍\u{1F308}"; // 🏳️‍🌈
const ENGLAND = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}"; // 🏴 tag sequence
const KEYCAP_1 = "1️⃣"; // 1️⃣
const HEART_EMOJI = "❤️"; // ❤️
const HEART_TEXT = "❤"; // ❤ (no FE0F)
const CHECK_TEXT = "✔"; // ✔
const SMILE_TEXT = "☺"; // ☺

for (const [label, seg] of [["Intl.Segmenter", true], ["fallback regex", false]] as const) {
  describe(`countEmojis (${label})`, () => {
    const count = (s: string) => countEmojis(s, seg).emojiCount;

    it("counts each multi-code-point sequence as one emoji", () => {
      expect(count(THUMBS_MEDIUM)).toBe(1);
      expect(count(WOMAN_TECH_MEDIUM)).toBe(1);
      expect(count(FAMILY)).toBe(1);
      expect(count(FLAG_FR)).toBe(1);
      expect(count(RAINBOW_FLAG)).toBe(1);
      expect(count(ENGLAND)).toBe(1);
      expect(count(KEYCAP_1)).toBe(1);
      expect(count(HEART_EMOJI)).toBe(1);
    });

    it("keeps adjacent flags separate", () => {
      expect(extractEmojis(FLAG_FR + FLAG_FR, seg)).toEqual([FLAG_FR, FLAG_FR]);
    });

    it("counts text-style pictographs without U+FE0F", () => {
      expect(count(HEART_TEXT)).toBe(1);
      expect(count(CHECK_TEXT)).toBe(1);
      expect(count(SMILE_TEXT)).toBe(1);
    });

    it("counts © ® ™ only with U+FE0F", () => {
      expect(count("Acme© ® ™")).toBe(0);
      expect(count("©️ ®️ ™️")).toBe(3);
    });

    it("ignores plain digits, # and *", () => {
      expect(count("Call 123 #1 *now*")).toBe(0);
    });

    it("computes totals, unique count and density", () => {
      const r = countEmojis("Launching our new drop today \u{1F680}\u{1F525} so excited!! \u{1F389}\u{1F389}", seg);
      expect(r.emojiCount).toBe(4);
      expect(r.uniqueEmojiCount).toBe(3);
      expect(r.uniqueEmojis[0]).toEqual({ emoji: "\u{1F389}", count: 2 });
      expect(r.totalCharacters).toBe(47);
      expect(r.emojiCharacters).toBe(4);
      expect(r.textCharacters).toBe(43);
      expect(r.emojiDensity).toBe(8.5);
    });

    it("measures character cost in code points", () => {
      const r = countEmojis(`Proud of my team ${WOMAN_TECH_MEDIUM}${FLAG_FR}${THUMBS_MEDIUM}`, seg);
      expect(r.emojiCount).toBe(3);
      expect(r.emojiCharacters).toBe(8);
      expect(r.totalCharacters).toBe(25);
    });

    it("page example: keycaps count, plain ™ does not", () => {
      const r = countEmojis("Rate us 1️⃣ to 5️⃣ ⭐⭐⭐ — Acme™", seg);
      expect(r.emojiCount).toBe(5);
      expect(r.uniqueEmojiCount).toBe(3);
    });

    it("handles empty input", () => {
      const r = countEmojis("", seg);
      expect(r).toMatchObject({ emojiCount: 0, uniqueEmojiCount: 0, emojiDensity: 0, totalCharacters: 0 });
    });
  });
}

describe("formatEmojiSummary", () => {
  it("produces a plain-text summary", () => {
    const text = formatEmojiSummary(countEmojis("hi \u{1F389}\u{1F389}"));
    expect(text).toBe(
      "Emoji count: 2\nUnique emoji: 1\nEmoji density: 40% of 5 characters\nBreakdown: \u{1F389} ×2"
    );
  });
});
