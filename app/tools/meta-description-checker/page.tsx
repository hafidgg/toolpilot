import type { Metadata } from "next";
import MetaDescriptionChecker from "@/components/calculators/MetaDescriptionChecker";
import Faq from "@/components/Faq";
import ToolPageHeader from "@/components/ToolPageHeader";
import RelatedTools from "@/components/RelatedTools";
import RelatedGuide from "@/components/RelatedGuide";
import HowToUse from "@/components/HowToUse";
import Examples from "@/components/Examples";
import { checkMetaDescription } from "@/lib/seo-calculations";
import { countChars, metaWorkedExamples } from "@/lib/meta-description-examples";

const SNIPPET_DOCS = "https://developers.google.com/search/docs/appearance/snippet";
const TITLE_DOCS = "https://developers.google.com/search/docs/appearance/title-link";

const gradeLabel = { empty: "Empty", short: "Short", good: "Within the rule of thumb", long: "Past the rule of thumb" } as const;

export const metadata: Metadata = {
  title: "Meta Description Checker — Search Snippet Preview",
  description:
    "Check your meta description against the ~155-character recommended length, a rule of thumb, with a live Google search preview.",
  alternates: { canonical: "/tools/meta-description-checker" },
  twitter: {
    card: "summary_large_image",
    title: "Meta Description Checker — Search Snippet Preview",
    description: "Check your meta description against the ~155-character recommended length, a rule of thumb, with a live Google search preview.",
  },
};

const howToSteps = [
  { text: "Write or paste your draft meta description, and a title if you have one." },
  { text: "Watch the counts, estimated widths and search preview update as you type, and switch between narrow and wide." },
  { text: "Consider trimming past ~155 characters, a rule of thumb — Google truncates snippets to fit the device width." },
  { text: "Copy the final version into your page's meta description tag." },
];

const exampleItems = [
  {
    title: "A description that fits",
    input: "Free online tools for content creators — character counters, YouTube helpers, and SEO utilities. No signup required.",
    output: "119 characters — fits comfortably within the search snippet.",
  },
  {
    title: "A description that gets cut off",
    description:
      "Google has no fixed limit, but truncates snippets as needed to fit the device width, shown with an ellipsis (…). Past the ~155-character rule of thumb, truncation becomes likely.",
  },
];

const faqItems = [
  {
    question: "Does Google always show my meta description?",
    answer:
      "Not always. Google sometimes generates its own snippet from page content if it thinks that better matches the search query, regardless of what you wrote in the meta description tag.",
  },
  {
    question: "Is there a minimum length that matters for SEO?",
    answer:
      "Google's documentation sets no minimum. Under about 120 characters the checker shows a neutral \"Short\" note, a rule of thumb meaning you may have room to add detail. A short, accurate description is fine; aim for enough detail to earn the click, with the key message near the start.",
  },
  {
    question: "Can Google change my title or description?",
    answer:
      "Yes. Google's snippet documentation says snippets are \"primarily created from the page content itself\", and that the meta description is used sometimes, not always. Its title link documentation says Google Search \"might modify the title link\" if it determines that the page title doesn't reflect the page content. A clear, accurate title and description make it more likely your own wording is shown.",
  },
  {
    question: "Does this tool show exactly how Google will cut my title?",
    answer:
      "No, it is an estimate. Google's title link documentation gives no length limit and no pixel width. Like snippets, which Google says are \"truncated in Google Search results as needed, typically to fit the device width\", titles are cut to suit the device, so the real cut-off can differ from the one shown here.",
  },
  {
    question: "Is this tool free?",
    answer:
      "Yes, completely free with no signup required.",
  },
  {
    question: "Is my text stored anywhere?",
    answer:
      "No — the check runs entirely in your browser using JavaScript. Nothing you type is sent to a server.",
  },
];

export default function MetaDescriptionCheckerPage() {
  return (
    <div className="max-w-6xl mx-auto px-6 py-16">
      <ToolPageHeader
        category="SEO & Web Tools"
        categoryHref="/categories/seo-web-tools"
        title="Meta Description Checker"
      >
        Write your title and meta description and see an illustrative search
          preview alongside the character counts.
      </ToolPageHeader>

      <div className="mt-10">
        <MetaDescriptionChecker />
      </div>

      <article className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">What is a meta description checker?</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            A meta description checker measures your draft description
            against the ~155-character recommended length, a rule of thumb
            (Google has no fixed limit and truncates snippets as needed,
            typically to fit the device width), and shows an illustrative preview
            of how the result may look. Add a title to check both together.
          </p>
        </div>
      </article>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">How to use it</h2>
        <HowToUse steps={howToSteps} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Examples</h2>
        <Examples items={exampleItems} />
      </div>

      <section className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">What Google&apos;s documentation says about length</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            Google&apos;s{" "}
            <a href={SNIPPET_DOCS} rel="noopener noreferrer" className="text-accent hover:underline">snippet documentation</a>{" "}
            states: &ldquo;There&apos;s no limit on how long a meta description can be, but the snippet is truncated in Google Search results as needed, typically to fit the device width.&rdquo; Its{" "}
            <a href={TITLE_DOCS} rel="noopener noreferrer" className="text-accent hover:underline">title link documentation</a>{" "}
            says the same about the <code>&lt;title&gt;</code> element: there&apos;s no length limit, and the title link is truncated as needed to fit the device width.
          </p>
          <p>
            Neither page gives a character or pixel count. The ~155 characters this tool uses is a rule of thumb for keeping your main point visible on most screens, not a Google cutoff.
          </p>
          <p>
            If you want to cap how much text Google shows, the snippet documentation points to the <code>max-snippet</code> robots meta directive, which lets you tell Google the maximum snippet length you want.
          </p>
        </div>
      </section>

      <section className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">How the width estimate works</h2>
        <p className="text-sm text-muted leading-relaxed">
          The checker measures your text with your browser&apos;s own font (Arial, or its default sans-serif), so results can differ from Google&apos;s. It then wraps the text into an illustrative box, one line for the title and two for the description, and marks what doesn&apos;t fit. A draft can be within a character rule of thumb and still overflow the narrow box.
        </p>
      </section>

      <section className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Meta titles vs meta descriptions</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            The title, set with the <code>&lt;title&gt;</code> element, is the clickable headline of a search result; Google calls it the title link. It should name the page in a few words, so someone scanning a list of results can tell at a glance what it is.
          </p>
          <p>
            The meta description is the short summary that can appear under that headline. Its job is different: it answers &ldquo;why this page?&rdquo; by adding the details the title has no room for, such as what is covered, who it is for, or a concrete fact like a price or duration.
          </p>
          <p>
            Google documents no length limit for either one, and truncates both to fit the device width. Titles are usually much shorter in practice because they are a headline, not a summary. Write the title first, then use the description to add information rather than repeat the title in longer form.
          </p>
        </div>
      </section>

      <section className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Why Google may show something different</h2>
        <div className="space-y-4 text-sm text-muted leading-relaxed">
          <p>
            Your meta description is a suggestion, not a guarantee. Google&apos;s documentation says snippets are &ldquo;primarily created from the page content itself&rdquo;, and that it uses the meta description sometimes, when it gives users a more accurate description of the page. The same page can show a different snippet for different searches.
          </p>
          <p>
            Titles work the same way. Google&apos;s title link documentation says it might modify the title link if it determines the page title doesn&apos;t reflect the page content, and it lists other sources it can draw on, such as the main visible heading on the page.
          </p>
          <p>
            The practical takeaway: write a title and description that accurately match the page. Wording that matches the content is the wording Google has the least reason to replace.
          </p>
        </div>
      </section>

      <section className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Worked examples</h2>
        <p className="text-sm text-muted leading-relaxed mb-6">
          Three title and description pairs, with character counts calculated by the same code the checker uses.
        </p>
        <div className="space-y-6">
          {metaWorkedExamples.map((ex) => {
            const grade = checkMetaDescription(ex.description);
            return (
              <div key={ex.label} className="bg-raised border border-line-soft rounded-md p-4">
                <div className="text-sm font-semibold text-ink mb-2">{ex.label}</div>
                <p className="text-sm text-[#8AB4F8]">{ex.title}</p>
                <p className="text-xs text-faint mt-1">Title: {countChars(ex.title)} characters</p>
                <p className="text-sm text-muted mt-3 leading-snug">{ex.description}</p>
                <p className="text-xs text-faint mt-1">
                  Description: {grade.length} characters — {gradeLabel[grade.status]}
                </p>
                <p className="text-xs text-muted mt-3 leading-relaxed">{ex.note}</p>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">
          Frequently asked questions
        </h2>
        <Faq items={faqItems} includeSchema={false} />
      </div>

      <div className="mt-20 max-w-2xl">
        <h2 className="h2-section mb-4">Limitations</h2>
        <div className="space-y-3 text-sm text-muted leading-relaxed">
          <p>The ~60 and ~155-character guidelines are rules of thumb, and the pixel widths are estimates. Google specifies neither, and the real cut-off varies by device. Because it depends on width, wide letters like &quot;W&quot; use up the space faster than narrow ones like &quot;i&quot;.</p>
          <p>The preview is a simplified mock-up, not a render of Google&apos;s results page: the font sizes, box widths and line counts are our choices. The checker can&apos;t tell whether your text is accurate, unique or likely to be shown.</p>
        </div>
      </div>

      <div className="mt-20 max-w-2xl">
        <RelatedTools categorySlug="seo-web-tools" currentSlug="meta-description-checker" />
      </div>
      <div className="mt-6 max-w-2xl">
        <RelatedGuide href="/blog/meta-description-best-practices" title="How to Write a Meta Description That Earns the Click" type="article" />
      </div>
    </div>
  );
}
