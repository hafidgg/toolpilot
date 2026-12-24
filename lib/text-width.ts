// Text-width estimates for search-result previews. Pure functions: callers
// supply `measure`, so nothing here touches the DOM and tests can use a fake.

export type Measure = (text: string) => number;

export interface FitResult {
  /** Text estimated to stay on screen. `visible + hidden` is always the input. */
  visible: string;
  /** Text past the estimated cut-off, including the whitespace before it. */
  hidden: string;
  truncated: boolean;
}

export const ELLIPSIS = "…";

/** Rough average glyph width for Arial prose, as a fraction of the font size. */
const AVERAGE_CHAR_EM = 0.5;

/** Collapses whitespace the way a browser does when it renders the text. */
export function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Estimated width of `text` on a single line, as a whole number of pixels. */
export function measureText(text: string, measure: Measure): number {
  if (text === "") return 0;
  return Math.round(measure(text));
}

/** Character-based fallback for when no real text measurement is available. */
export function averageCharMeasure(fontSizePx: number): Measure {
  return (text) => Array.from(text).length * fontSizePx * AVERAGE_CHAR_EM;
}

/**
 * Returns the index where a line starting at `start` ends. Breaks between
 * words. A word is split only when it can't fit on any full line, or when it
 * is the very first word and nothing would be visible otherwise.
 */
function lineEnd(
  text: string,
  start: number,
  limit: number,
  fullWidth: number,
  measure: Measure
): number {
  const wordPattern = /\S+/g;
  wordPattern.lastIndex = start;
  let lineStart = -1;
  let end = start;

  for (let match = wordPattern.exec(text); match; match = wordPattern.exec(text)) {
    if (lineStart === -1) lineStart = match.index;
    if (measure(text.slice(lineStart, wordPattern.lastIndex)) <= limit) {
      end = wordPattern.lastIndex;
      continue;
    }
    if (end > start) return end;

    const canSplit = text.slice(0, start).trim() === "" || measure(match[0]) > fullWidth;
    if (!canSplit) return start;
    let splitAt = lineStart;
    for (const char of match[0]) {
      if (measure(text.slice(lineStart, splitAt + char.length)) > limit) break;
      splitAt += char.length;
    }
    return splitAt > lineStart ? splitAt : start;
  }
  return end;
}

/**
 * Estimates how much of `text` fits in `maxLines` lines of `maxWidth`. When it
 * doesn't all fit, room for an ellipsis is reserved on the last line.
 */
export function fitText(
  text: string,
  maxWidth: number,
  maxLines: number,
  measure: Measure
): FitResult {
  if (text.trim() === "") return { visible: text, hidden: "", truncated: false };
  if (!(maxWidth > 0) || !(maxLines >= 1)) {
    return { visible: "", hidden: text, truncated: true };
  }

  const lines = Math.floor(maxLines);
  let lastLineStart = 0;
  let position = 0;
  for (let line = 1; line <= lines; line++) {
    lastLineStart = position;
    position = lineEnd(text, position, maxWidth, maxWidth, measure);
    if (text.slice(position).trim() === "") {
      return { visible: text, hidden: "", truncated: false };
    }
    if (position === lastLineStart) break; // Not even one character fits.
  }

  const cut = lineEnd(text, lastLineStart, maxWidth - measure(ELLIPSIS), maxWidth, measure);
  return { visible: text.slice(0, cut), hidden: text.slice(cut), truncated: true };
}
