import { checkMetaDescription } from "./seo-calculations";

export interface MetaWorkedExample {
  label: string;
  title: string;
  description: string;
  note: string;
}

// Worked examples shown on /tools/meta-description-checker. Character counts
// are computed with the same function the checker uses, never typed by hand,
// and are pinned in lib/__tests__/meta-description.test.ts.
export const metaWorkedExamples: MetaWorkedExample[] = [
  {
    label: "Product page",
    title: "Waterproof Hiking Boots for Women | Trailhead Outfitters",
    description:
      "Lightweight waterproof hiking boots in sizes 5–12. Free returns within 60 days, and every pair is tested on wet rock before it ships.",
    note: "The description leads with what the page sells, then adds two concrete facts a shopper compares on.",
  },
  {
    label: "How-to article",
    title: "How to Repot a Snake Plant Without Damaging the Roots",
    description: "Repot a snake plant in five steps.",
    note: "Accurate, but short. There is room to say who it is for or what the reader needs, such as soil type or timing.",
  },
  {
    label: "Local business",
    title: "Riverside Dental Clinic — Family Dentist in Springfield",
    description:
      "Family dentist in Springfield offering check-ups, fillings, whitening, crowns, implants, emergency appointments, Saturday hours, children's dentistry and payment plans for all treatments.",
    note: "Reads like a keyword list and runs past the rule of thumb, so the end may be cut off. Pick the two or three services people search for most.",
  },
];

export function countChars(text: string): number {
  return checkMetaDescription(text).length;
}
