"use client";

import { useMemo, useState } from "react";
import {
  DEFAULT_PACE,
  PACE_PRESETS,
  estimateScriptLength,
  formatDuration,
} from "@/lib/script-length";

export default function VideoScriptLengthCalculator() {
  const [text, setText] = useState("");
  const [wpm, setWpm] = useState(String(DEFAULT_PACE));
  const [pauses, setPauses] = useState("0");
  const [pauseSeconds, setPauseSeconds] = useState("2");

  const result = useMemo(
    () =>
      estimateScriptLength({
        text,
        wpm: parseFloat(wpm),
        pauses: parseFloat(pauses),
        pauseSeconds: parseFloat(pauseSeconds),
      }),
    [text, wpm, pauses, pauseSeconds]
  );

  const hasText = result.words > 0;

  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div className="panel p-6">
        <label className="eyebrow" htmlFor="script-input">Your script</label>
        <textarea
          id="script-input"
          className="field-input mt-4 h-56 resize-none font-body text-base leading-relaxed"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste your video script..."
        />

        <div className="mt-4">
          <label className="field-label" htmlFor="wpm-input">
            Speaking pace (words per minute)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="wpm-input"
              type="number"
              inputMode="decimal"
              min={1}
              className="field-input w-24 font-mono"
              value={wpm}
              onChange={(e) => setWpm(e.target.value)}
            />
            <div className="flex gap-2" role="group" aria-label="Pace presets">
              {PACE_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setWpm(String(v))}
                  aria-pressed={wpm === String(v)}
                  className={`px-3 py-1.5 rounded-md text-sm font-mono border transition-colors ${
                    wpm === String(v)
                      ? "bg-accent-soft border-accent-dim text-accent"
                      : "bg-raised border-line-soft text-muted hover:text-ink"
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 text-xs text-faint">
            Presets are estimates, not measured rates. Adjust to match your own delivery.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="field-label" htmlFor="pauses-input">Pauses (optional)</label>
            <input
              id="pauses-input"
              type="number"
              inputMode="numeric"
              min={0}
              className="field-input font-mono"
              value={pauses}
              onChange={(e) => setPauses(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="pause-seconds-input">Seconds per pause</label>
            <input
              id="pause-seconds-input"
              type="number"
              inputMode="decimal"
              min={0}
              className="field-input font-mono"
              value={pauseSeconds}
              onChange={(e) => setPauseSeconds(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="panel terminal-grid p-6" aria-live="polite">
        <span className="eyebrow">Result</span>
        {!result.valid ? (
          <p className="mt-4 text-sm text-muted">
            Enter a speaking pace greater than 0 words per minute.
          </p>
        ) : (
          <div className="mt-4 space-y-5">
            <div className="flex items-baseline justify-between border-b border-line-soft pb-4">
              <span className="text-sm text-muted">Estimated length</span>
              <span className="readout text-2xl font-semibold text-ink">
                {formatDuration(result.totalSeconds)}
              </span>
            </div>
            <div className="bg-raised border border-line-soft rounded-md px-4 py-3 flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-muted">Word count</span>
              <span className="readout text-sm font-semibold text-ink">{result.words}</span>
            </div>
            {result.pauseSeconds > 0 && (
              <div className="bg-raised border border-line-soft rounded-md px-4 py-3 flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-muted">Pause time included</span>
                <span className="readout text-sm font-semibold text-ink">
                  {formatDuration(result.pauseSeconds)}
                </span>
              </div>
            )}
            <div>
              <span className="text-xs uppercase tracking-wider text-muted">Fits within</span>
              <ul className="mt-2 space-y-2">
                {result.limits.map((l) => (
                  <li
                    key={l.id}
                    className="flex items-start justify-between gap-3 text-sm border-b border-line-soft pb-2"
                  >
                    <span className="text-ink">
                      {l.label} ({formatDuration(l.seconds)})
                      <span className="block text-xs text-faint">{l.note}</span>
                    </span>
                    <span className={`font-mono text-xs ${hasText && !l.fits ? "text-loss" : "text-gain"}`}>
                      {!hasText ? "—" : l.fits ? "Fits" : "Too long"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
