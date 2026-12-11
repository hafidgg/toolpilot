import type { Metadata } from "next";
import VideoScriptLengthCalculator from "@/components/calculators/VideoScriptLengthCalculator";
import ToolPageHeader from "@/components/ToolPageHeader";
import RelatedTools from "@/components/RelatedTools";
import HowToUse from "@/components/HowToUse";
import Examples from "@/components/Examples";
import Faq from "@/components/Faq";
import { YOUTUBE_SHORTS_SOURCE, YOUTUBE_UPLOAD_SOURCE } from "@/lib/script-length";

const TITLE = "Video Script Length Calculator";
const DESCRIPTION =
  "Paste a script to estimate speaking time at your pace, add pauses, and check it against YouTube's 3-minute Shorts and 15-minute default upload limits.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/tools/video-script-length-calculator" },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const howToSteps = [
  { text: "Paste your video script into the box." },
  { text: "Set your speaking pace in words per minute, or start from one of the presets and adjust it." },
  { text: "Optionally add the number of pauses and how many seconds each one lasts." },
  { text: "Read the estimated length and check which YouTube length limits it fits within." },
];

const exampleItems = [
  {
    title: "A Shorts script: 450 words at 150 wpm",
    description:
      "450 ÷ 150 × 60 = 180 seconds, shown as 3:00, which fits the 3-minute Shorts limit. Add 4 pauses of 2 seconds and the estimate becomes 188 seconds (3:08), which is too long for Shorts.",
  },
  {
    title: "A tutorial script: 1,800 words at 130 wpm",
    description:
      "1,800 ÷ 130 × 60 = 830.8 seconds, rounded to 831 seconds and shown as 13:51. That fits within the 15-minute default upload limit but not within Shorts.",
  },
];

const faqItems = [
  {
    question: "Which speaking pace should I use?",
    answer:
      "The presets (130, 150 and 170 words per minute) are starting points, not measured rates. The most accurate pace is your own: read a 150-word passage aloud at your normal delivery, time it, and divide 150 by the minutes it took.",
  },
  {
    question: "Why might my recording run longer than the estimate?",
    answer:
      "The estimate only counts words and the pauses you enter. B-roll, on-screen demos, music, intros and retakes kept in the edit all add time the script doesn't show.",
  },
  {
    question: "How are pauses counted?",
    answer:
      "Pause time is the number of pauses multiplied by the seconds per pause, added to the speaking time before rounding. Leave pauses at 0 to ignore them.",
  },
  {
    question: "Does it work for scripts that aren't in English?",
    answer:
      "Words are counted with your browser's word segmentation, so Chinese, Japanese and Thai scripts written without spaces are split into words. Words-per-minute rates vary a lot between languages, so set a pace you've timed yourself in that language.",
  },
  {
    question: "Is my script sent anywhere?",
    answer: "Your script is processed in your browser and is not sent to a server.",
  },
];

export default function VideoScriptLengthCalculatorPage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <ToolPageHeader
        category="YouTube Tools"
        categoryHref="/categories/youtube-tools"
        title="Video Script Length Calculator"
      >
        Paste a video script to estimate how long it takes to say at your
        pace, including pauses, and see whether it fits YouTube&apos;s Shorts
        and upload length limits.
      </ToolPageHeader>

      <div className="mt-10">
        <VideoScriptLengthCalculator />
      </div>

      <p className="mt-6 max-w-2xl text-xs text-faint leading-relaxed">
        Limits come from YouTube Help:{" "}
        <a href={YOUTUBE_SHORTS_SOURCE} className="underline hover:text-ink" target="_blank" rel="noopener noreferrer">
          Shorts length
        </a>
        ,{" "}
        <a href={YOUTUBE_UPLOAD_SOURCE} className="underline hover:text-ink" target="_blank" rel="noopener noreferrer">
          15-minute default upload limit
        </a>{" "}
        and{" "}
        <a href={YOUTUBE_UPLOAD_SOURCE} className="underline hover:text-ink" target="_blank" rel="noopener noreferrer">
          12-hour maximum
        </a>
        . YouTube may change them. The 12-hour check covers duration only; the
        256 GB file size limit is not checked.
      </p>

      <article className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">What is a video script length calculator?</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            It turns a written script into an estimated running time. Paste the
            words you plan to say, set how fast you speak, and it shows the
            word count, the estimated length in minutes and seconds, and
            whether that length fits within YouTube&apos;s limits for Shorts
            and for uploads. Use it to trim a script before you record rather
            than after.
          </p>
        </div>

        <h2 className="h2-section mb-4 mt-10">How the estimate is calculated</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p className="font-mono text-ink">
            seconds = (words ÷ words per minute) × 60 + pauses × seconds per pause
          </p>
          <p>
            The result is rounded to the nearest second. The limit check uses
            that same rounded number, so the verdict always matches the time
            shown. A script estimated at exactly 3:00 fits the Shorts limit;
            3:01 does not.
          </p>
          <p>
            The speaking pace is an estimate you control. People speak at very
            different rates, so time yourself reading part of the script for
            the most reliable figure.
          </p>
        </div>
      </article>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">How to use the calculator</h2>
        <HowToUse steps={howToSteps} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Worked examples</h2>
        <Examples items={exampleItems} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Frequently asked questions</h2>
        <Faq items={faqItems} includeSchema={false} />
      </div>

      <div className="mt-20 max-w-2xl">
        <RelatedTools categorySlug="youtube-tools" currentSlug="video-script-length-calculator" />
      </div>
    </div>
  );
}
