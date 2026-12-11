// Video script length estimate: words ÷ pace, plus optional pauses.
// Platform limits below are only those verified against official YouTube Help pages.

export interface ScriptLimit {
  id: string;
  label: string;
  note: string;
  seconds: number;
  sourceUrl: string;
}

export const YOUTUBE_SHORTS_SOURCE = "https://support.google.com/youtube/answer/15424877";
export const YOUTUBE_UPLOAD_SOURCE = "https://support.google.com/youtube/answer/71673";

export const SCRIPT_LIMITS: ScriptLimit[] = [
  {
    id: "youtube-shorts",
    label: "YouTube Shorts",
    note: "up to 3 minutes",
    seconds: 180,
    sourceUrl: YOUTUBE_SHORTS_SOURCE,
  },
  {
    id: "youtube-default-upload",
    label: "YouTube default upload limit",
    note: "15 minutes; verified accounts can upload longer",
    seconds: 15 * 60,
    sourceUrl: YOUTUBE_UPLOAD_SOURCE,
  },
  {
    id: "youtube-max-duration",
    label: "YouTube maximum length",
    note: "12 hours (duration only; the 256 GB file size limit is not checked)",
    seconds: 12 * 60 * 60,
    sourceUrl: YOUTUBE_UPLOAD_SOURCE,
  },
];

// Adjustable defaults, not verified facts.
export const PACE_PRESETS = [130, 150, 170] as const;
export const DEFAULT_PACE = 150;

type SegmenterCtor = new (
  locale?: string,
  options?: { granularity: "word" }
) => { segment(input: string): Iterable<{ isWordLike?: boolean }> };

/**
 * Counts words. Uses Intl.Segmenter (word granularity) when available so
 * scripts written without spaces (Chinese, Japanese, Thai) are split into
 * words; otherwise falls back to splitting on whitespace.
 */
export function countScriptWords(text: string, useSegmenter = true): number {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const Seg = (Intl as { Segmenter?: SegmenterCtor }).Segmenter;
  if (useSegmenter && Seg) {
    let n = 0;
    for (const s of new Seg(undefined, { granularity: "word" }).segment(trimmed)) {
      if (s.isWordLike) n++;
    }
    return n;
  }
  return trimmed.split(/\s+/).length;
}

export function isValidPace(wpm: number): boolean {
  return Number.isFinite(wpm) && wpm > 0;
}

export interface ScriptLengthInput {
  text: string;
  wpm: number;
  pauses?: number;
  pauseSeconds?: number;
}

export interface LimitCheck extends ScriptLimit {
  fits: boolean;
}

export interface ScriptLengthResult {
  words: number;
  valid: boolean;
  speakingSeconds: number;
  pauseSeconds: number;
  /** Rounded total; the same value is displayed and used for limit checks. */
  totalSeconds: number;
  limits: LimitCheck[];
}

function nonNegative(n: number | undefined): number {
  return n !== undefined && Number.isFinite(n) && n > 0 ? n : 0;
}

export function estimateScriptLength(input: ScriptLengthInput): ScriptLengthResult {
  const words = countScriptWords(input.text);
  const valid = isValidPace(input.wpm);
  const pauseSeconds = Math.floor(nonNegative(input.pauses)) * nonNegative(input.pauseSeconds);
  const speakingSeconds = valid ? (words / input.wpm) * 60 : 0;
  const totalSeconds = valid ? Math.round(speakingSeconds + pauseSeconds) : 0;
  return {
    words,
    valid,
    speakingSeconds,
    pauseSeconds,
    totalSeconds,
    limits: SCRIPT_LIMITS.map((l) => ({ ...l, fits: valid && totalSeconds <= l.seconds })),
  };
}

/** Formats whole seconds as m:ss, or h:mm:ss from one hour. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
