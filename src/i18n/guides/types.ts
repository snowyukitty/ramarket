// Copy for the technical guides. zh-Hant carries the full articles in
// Guide.astro; this pack holds what every locale shares: titles, index
// descriptions, figure labels, and the summary shown on the ja/en pages.

export type GuideSlug = 'udimm-vs-sodimm' | 'jedec-vs-expo' | 'am5-2dimm-vs-4dimm';

export interface GuideItem {
  title: string;
  /** One line for the guide index. */
  desc: string;
  /** Opening paragraph of the summary. */
  lede: string;
  figure: {
    /** Accessible name of the figure (aria-label). */
    aria: string;
    caption: string;
    /** Text drawn inside the SVG; keys are fixed per guide. */
    labels: Record<string, string>;
  };
  /** Key points of the summary, each one sentence or two. */
  points: string[];
}

export interface GuidePack {
  kicker: string;
  indexTitle: string;
  indexLede: string;
  keyPoints: string;
  /** Link from a summary to the full Traditional Chinese article. */
  fullArticle: string;
  /** Note that the summary condenses a longer zh-Hant article. */
  summaryNote: string;
  sourceAmd: string;
  /** "{date}" is replaced with the ISO date the source was checked. */
  checkedOn: string;
  disclaimer: string;
  items: Record<GuideSlug, GuideItem>;
}
