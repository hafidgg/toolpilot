"use client";

import { useEffect, useMemo, useState } from "react";
import { formatNumber } from "@/lib/format";
import { checkMetaDescription, checkPageTitle, TITLE_RULE_OF_THUMB } from "@/lib/seo-calculations";
import {
  averageCharMeasure,
  collapseWhitespace,
  ELLIPSIS,
  fitText,
  measureText,
  type FitResult,
  type Measure,
} from "@/lib/text-width";

// Illustrative values only. Google publishes no widths, font sizes or line
// counts for search results.
const PREVIEW_FONT = "Arial, sans-serif";
const TITLE_FONT_PX = 20;
const DESCRIPTION_FONT_PX = 14;
const TITLE_LINES = 1;
const DESCRIPTION_LINES = 2;
const PREVIEW_PADDING_PX = 16;
const PREVIEW_BORDER_PX = 1;
const PREVIEW_WIDTHS = [
  { key: "narrow", label: "Narrow (mobile-like)", px: 360 },
  { key: "wide", label: "Wide (desktop-like)", px: 600 },
] as const;

type PreviewKey = (typeof PREVIEW_WIDTHS)[number]["key"];
type MeasureSource = "pending" | "canvas" | "characters";

const fallbackMeasures = {
  title: averageCharMeasure(TITLE_FONT_PX),
  description: averageCharMeasure(DESCRIPTION_FONT_PX),
};

/** Browser only. Returns null when a 2D canvas isn't available. */
function createCanvasMeasures(): typeof fallbackMeasures | null {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return null;
  const measureAt = (fontPx: number): Measure => (text) => {
    context.font = `${fontPx}px ${PREVIEW_FONT}`;
    return context.measureText(text).width;
  };
  return { title: measureAt(TITLE_FONT_PX), description: measureAt(DESCRIPTION_FONT_PX) };
}

function FittedText({ fit }: { fit: FitResult }) {
  if (!fit.truncated) return <>{fit.visible}</>;
  return (
    <>
      {fit.visible}
      {ELLIPSIS}
      <span className="sr-only"> (may be cut off from here:) </span>
      <span className="text-muted line-through">{fit.hidden}</span>
    </>
  );
}

export default function MetaDescriptionChecker() {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [previewKey, setPreviewKey] = useState<PreviewKey>("wide");
  const [measures, setMeasures] = useState(fallbackMeasures);
  const [measureSource, setMeasureSource] = useState<MeasureSource>("pending");

  useEffect(() => {
    const canvasMeasures = createCanvasMeasures();
    if (canvasMeasures) setMeasures(canvasMeasures);
    setMeasureSource(canvasMeasures ? "canvas" : "characters");
  }, []);

  const titleResult = useMemo(() => checkPageTitle(title), [title]);
  const result = useMemo(() => checkMetaDescription(text), [text]);

  const containerPx = PREVIEW_WIDTHS.find((w) => w.key === previewKey)!.px;
  const textPx = containerPx - 2 * PREVIEW_PADDING_PX;

  const titleView = useMemo(() => {
    const shown = collapseWhitespace(title);
    return {
      width: measureText(shown, measures.title),
      fit: fitText(shown, textPx, TITLE_LINES, measures.title),
    };
  }, [title, textPx, measures]);

  const descriptionView = useMemo(() => {
    const shown = collapseWhitespace(text);
    return {
      width: measureText(shown, measures.description),
      fit: fitText(shown, textPx, DESCRIPTION_LINES, measures.description),
    };
  }, [text, textPx, measures]);

  const titleStatusColor =
    titleResult.status === "within"
      ? "text-gain"
      : titleResult.status === "long"
      ? "text-[#F5A623]"
      : "text-muted";

  const statusColor =
    result.status === "good"
      ? "text-gain"
      : result.status === "long"
      ? "text-loss"
      : "text-muted";

  const titleRatio = Math.min(titleResult.length / TITLE_RULE_OF_THUMB, 1);
  const ratio = Math.min(result.length / 155, 1);

  return (
    <div className="panel p-6 md:p-8 max-w-2xl">
      <label className="field-label" htmlFor="meta-title-input">Title (optional)</label>
      <input
        id="meta-title-input"
        type="text"
        className="field-input font-body text-base"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Write your page's title..."
        maxLength={200}
        aria-describedby="meta-title-status"
      />

      <div className="mt-4 h-1.5 w-full bg-raised border border-line-soft rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${
            titleResult.status === "long" ? "bg-[#F5A623]" : "bg-accent"
          }`}
          style={{ width: `${titleRatio * 100}%` }}
        />
      </div>

      <div aria-live="polite">
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className={`readout text-sm font-semibold ${titleStatusColor}`}>
            {`${titleResult.length} / ~${TITLE_RULE_OF_THUMB} characters`}
          </span>
          <span className="readout text-xs text-muted">
            {`≈ ${formatNumber(titleView.width)} px (estimate)`}
          </span>
        </div>
        <p id="meta-title-status" className="mt-2 text-sm text-muted">{titleResult.message}</p>
      </div>
      <p className="mt-1 text-xs text-muted">
        ~{TITLE_RULE_OF_THUMB} characters is a rule of thumb, not a Google limit.
      </p>

      <label className="field-label mt-8" htmlFor="meta-description-input">Meta description</label>
      <textarea
        id="meta-description-input"
        className="field-input h-24 resize-none font-body text-base leading-relaxed"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Write your page's meta description..."
        maxLength={300}
        aria-describedby="meta-description-status"
      />

      <div className="mt-4 h-1.5 w-full bg-raised border border-line-soft rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${
            result.status === "long" ? "bg-loss" : "bg-accent"
          }`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>

      <div aria-live="polite">
        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className={`readout text-sm font-semibold ${statusColor}`}>
            {`${result.length} / ~155 recommended`}
          </span>
          <span className="readout text-xs text-muted">
            {`≈ ${formatNumber(descriptionView.width)} px (estimate)`}
          </span>
        </div>
        <p id="meta-description-status" className="mt-2 text-sm text-muted">{result.message}</p>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] uppercase tracking-wider text-muted">
          Search result preview
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Preview width">
          {PREVIEW_WIDTHS.map((w) => (
            <button
              key={w.key}
              type="button"
              onClick={() => setPreviewKey(w.key)}
              aria-pressed={previewKey === w.key}
              className={`px-3 py-1.5 rounded-md text-xs border transition-colors ${
                previewKey === w.key
                  ? "bg-accent-soft border-accent text-accent font-semibold underline underline-offset-4"
                  : "bg-raised border-line-soft text-muted hover:text-ink"
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fixed-width box so its line breaks match the estimate; it scrolls
          sideways on screens narrower than the chosen width. */}
      <div
        className="mt-3 overflow-x-auto rounded-md border border-line-soft bg-raised"
        role="region"
        aria-label="Search result preview"
        tabIndex={0}
        style={{ maxWidth: containerPx + 2 * PREVIEW_BORDER_PX }}
      >
        <div
          className="relative box-border break-words"
          style={{ width: containerPx, padding: PREVIEW_PADDING_PX, fontFamily: PREVIEW_FONT }}
        >
          <p className="text-[#BDC1C6] text-xs">example.com › your-page</p>
          <p className="text-[#8AB4F8] mt-1" style={{ fontSize: TITLE_FONT_PX, lineHeight: 1.3 }}>
            {titleView.fit.visible || titleView.fit.hidden ? (
              <FittedText fit={titleView.fit} />
            ) : (
              "Your page title"
            )}
          </p>
          <p
            className="text-[#BDC1C6] mt-1"
            style={{ fontSize: DESCRIPTION_FONT_PX, lineHeight: 1.5 }}
          >
            {descriptionView.fit.visible || descriptionView.fit.hidden ? (
              <FittedText fit={descriptionView.fit} />
            ) : (
              "Your meta description preview will appear here."
            )}
          </p>
        </div>
      </div>

      <p className="mt-3 text-xs text-muted">
        <s>Struck-through text</s> after an ellipsis (…) = may be cut off.
      </p>
      <p className="mt-1 text-xs text-muted">
        Illustrative widths, not Google&apos;s. Actual truncation varies by device, font and
        Google&apos;s own rendering.
      </p>
      {measureSource === "characters" && (
        <p className="mt-1 text-xs text-muted">
          Your browser can&apos;t measure text here, so the px figures are character-based: an
          average width per character.
        </p>
      )}
    </div>
  );
}
