import type { Metadata } from "next";
import EmojiCounter from "@/components/calculators/EmojiCounter";
import ToolPageHeader from "@/components/ToolPageHeader";
import RelatedTools from "@/components/RelatedTools";
import RelatedGuide from "@/components/RelatedGuide";
import HowToUse from "@/components/HowToUse";
import Examples from "@/components/Examples";
import Faq from "@/components/Faq";

export const metadata: Metadata = {
  title: "Emoji Counter: Count Total and Unique Emojis",
  description: "Count emojis in captions, bios or comments. Skin tones, flags and combined emoji count as one. See per-emoji totals and copy the result.",
  alternates: { canonical: "/tools/emoji-counter" },
  twitter: {
    card: "summary_large_image",
    title: "Emoji Counter: Count Total and Unique Emojis",
    description: "Count emojis in captions, bios or comments. Skin tones, flags and combined emoji count as one. See per-emoji totals and copy the result.",
  },
};

const howToSteps = [
  { text: "Paste your caption, bio, or comment into the box." },
  { text: "Check the emoji count, unique emoji count and emoji density in the result panel." },
  { text: "Review the breakdown to see which specific emoji repeat and how often." },
  { text: "Trim repeated or excess emoji if the total feels heavy, or use Copy result to save the summary." },
];

const exampleItems = [
  {
    title: "A launch caption: “Launching our new drop today 🚀🔥 so excited!! 🎉🎉”",
    description:
      "4 emoji, 3 unique (🎉 appears twice). The text is 47 characters, 4 of them emoji, so emoji density is 8.5%.",
  },
  {
    title: "Skin tones and flags: “Proud of my team 👩🏽‍💻🇫🇷👍🏽”",
    description:
      "3 emoji, but they use 8 characters: 👩🏽‍💻 is 4 code points, 🇫🇷 is 2 and 👍🏽 is 2. The whole text is 25 characters.",
  },
  {
    title: "Keycaps and legal symbols: “Rate us 1️⃣ to 5️⃣ ⭐⭐⭐ — Acme™”",
    description:
      "5 emoji: two keycaps and three stars. The plain ™ in “Acme™” is not counted, because it has no emoji-style marker.",
  },
];

const faqItems = [
  {
    question: "Does an emoji with a skin tone count as one emoji?",
    answer:
      "Yes. 👍🏽 is counted as one emoji, even though it is stored as two Unicode code points (the hand plus the skin-tone modifier). Its character cost is shown as 2.",
  },
  {
    question: "Do flags and combined emoji like 👨‍👩‍👧 count as one?",
    answer:
      "Yes. A flag such as 🇫🇷 is two regional-indicator characters, and 👨‍👩‍👧 is three emoji joined by invisible zero-width joiners. Each displays as one emoji, so each is counted once.",
  },
  {
    question: "Why is the character count higher than the emoji count?",
    answer:
      "Many emoji are built from several Unicode code points. The emoji count shows how many emoji you see; Emoji Characters shows how many code points they use. Platforms may count characters differently again, so check against the app you post to.",
  },
  {
    question: "What is emoji density?",
    answer:
      "The share of your text's characters taken up by emoji: emoji characters divided by total characters, as a percentage. Characters are counted as Unicode code points.",
  },
  {
    question: "Is my text sent anywhere?",
    answer:
      "Your text is processed in your browser and is not sent to a server.",
  },
  {
    question: "Is it free, and does it work on mobile?",
    answer:
      "Yes to both. It's free with no signup, and works in a phone browser, including emoji pasted from your phone's keyboard.",
  },
];

export default function EmojiCounterPage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <ToolPageHeader
        category="Text Tools"
        categoryHref="/categories/text-tools"
        title="Emoji Counter"
      >
        Paste a caption, bio, or comment to see exactly how many emojis it
          contains, which ones repeat, and how much of your character limit
          they&apos;re eating up.
      </ToolPageHeader>

      <div className="mt-10">
        <EmojiCounter />
      </div>

      <article className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">What is an emoji counter?</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            An emoji counter scans a piece of text and counts how many
            emoji it contains, along with a breakdown of which specific
            emoji repeat. Content creators and social media managers use it
            to check whether a caption is emoji-heavy before publishing, and
            to see the real character cost emoji add to a post.
          </p>
        </div>

        <h2 className="h2-section mb-4 mt-10">
          Why emoji count actually matters
        </h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            Emojis count against most platforms&apos; character limits the
            same way letters do — sometimes at a higher cost, since certain
            emoji are stored as multiple Unicode code points. A caption that
            looks short can quietly burn through a large chunk of your
            available characters before you&apos;ve written a single real
            word.
          </p>
          <p>
            This tool exists for a simple reason — most text editors won&apos;t
            tell you your real emoji count, and copy-pasting into a
            platform&apos;s composer to check is slow. Paste your draft here
            first, trim if the breakdown looks heavy, then paste the final
            version where it&apos;s going.
          </p>
        </div>
      </article>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">How to use the emoji counter</h2>
        <HowToUse steps={howToSteps} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Examples</h2>
        <Examples items={exampleItems} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Frequently asked questions</h2>
        <Faq items={faqItems} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">How emojis are counted</h2>
        <div className="space-y-3 text-sm text-muted leading-relaxed">
          <p>
            The counter splits your text into the characters you actually see
            (Unicode grapheme clusters) and counts each one that is an emoji.
            That means:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Skin-tone emoji like 👍🏽 count as one.</li>
            <li>Emoji joined with zero-width joiners, like 👨‍👩‍👧 or 👩🏽‍💻, count as one.</li>
            <li>Flags like 🇫🇷 (two regional-indicator letters) count as one.</li>
            <li>Keycaps like 1️⃣ count as one; plain digits, # and * do not.</li>
            <li>
              Symbols that also have a plain-text form, like ❤ ✔ ☺, are
              counted even without the invisible emoji-style marker (U+FE0F),
              because most phones and apps show them as emoji.
            </li>
            <li>
              The exception is © ® ™: they count only when followed by U+FE0F,
              so ordinary legal symbols in your text are not counted.
            </li>
          </ul>
          <p>
            Character figures (total, emoji characters, density) are counted in
            Unicode code points, so one emoji can cost several characters.
            Platforms may count differently. In older browsers without grapheme
            splitting, a pattern-based fallback applies the same rules. Emoji
            added to Unicode after your browser was last updated may not be
            recognized.
          </p>
        </div>
      </div>

      <div className="mt-20 max-w-2xl">
        <RelatedTools categorySlug="text-tools" currentSlug="emoji-counter" />
      </div>
      <div className="mt-6 max-w-2xl">
        <RelatedGuide href="/blog/how-many-emojis-is-too-many" title="How Many Emojis Is Too Many in a Caption?" type="article" />
      </div>
    </div>
  );
}
