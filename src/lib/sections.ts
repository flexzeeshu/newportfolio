import { stageHeight } from "./hooks";

/* ════════════════════════════════════════════════════════════════════
 * The page's scroll map — one place for every section's length, its
 * resting beats (keyboard snap points), where the nav lands, and what
 * colour sits under the nav at any moment.
 *
 * All positions are measured from the DOM, never derived from
 * `innerHeight`, so they stay right on phones whose URL bar changes the
 * visible height mid-scroll.
 *
 * Progress values are the section's *pinned* progress (0 → 1 while its
 * sticky stage is held), the same value its timeline is authored in.
 * ════════════════════════════════════════════════════════════════════ */

export type SectionId = "hero" | "about" | "expertise" | "statement" | "work" | "contact";
/** Tone of the background under the nav: "light" → nav draws dark ink. */
export type Tone = "light" | "dark";

type Spec = {
  /** container height in screens (the stage itself is one of them) */
  screens: number;
  /** resting beats, in pinned progress */
  snaps: number[];
  tone: (p: number) => Tone;
};

export const ORDER: SectionId[] = ["hero", "about", "expertise", "statement", "work", "contact"];

/**
 * Who I am is authored in *screens of scroll* (1 = one viewport of wheel
 * travel), so every move's length is a number you can read and tune, and
 * stretching one move never shifts the others. `WHO_RANGE` is the pinned
 * travel; the section is one screen taller (the stage itself).
 *
 * It lives here, not in the component, because the snap points, the nav's
 * tone flip and the nav target are all read from the same beats.
 */
export const WHO_RANGE = 11;
const at = (screens: number) => screens / WHO_RANGE;
const span = (from: number, to: number): [number, number] => [at(from), at(to)];

export const WHO = {
  rise: span(0.4, 1.9), //   portrait comes up from below, title lifts
  card: at(2.3), //          resting beat: title + small portrait
  open: span(2.7, 4.1), //   title parts, card grows
  flood: span(4.1, 5.7), //  dark field spreads out of the card
  glide: span(5.0, 6.4), //  portrait travels to its panel, lands with paragraph 1
  /** paragraph i starts at `para + i * step`; in · hold · out run inside one step */
  para: at(6.0),
  step: at(1.04),
  paraIn: at(0.32),
  paraHold: at(0.72),
  paraOut: at(1.0),
  /** resting beat of a paragraph: the middle of its hold */
  paraBeat: at(0.52),
  closeBox: span(10.0, 10.75), // portrait to the closing frame
  closeText: span(10.2, 10.8), // the closing sentence lands as the portrait settles
};

// the nav flips to light ink when the dark field reaches it, ~80% through the flood
const WHO_DARK_AT = WHO.flood[0] + (WHO.flood[1] - WHO.flood[0]) * 0.8;
const whoBeat = (i: number) => WHO.para + i * WHO.step + WHO.paraBeat;

/**
 * Where Contact's timed transition is, in its authored progress. ContactSequence writes it on every
 * frame of the play and fires "portfolio:contact" so the nav can re-read its tone and visibility.
 */
export const contactPlay = { at: 0 };
export function setContactPlay(at: number) {
  if (at === contactPlay.at) return;
  contactPlay.at = at;
  window.dispatchEvent(new Event("portfolio:contact"));
}

export const SECTIONS: Record<SectionId, Spec> = {
  hero: { screens: 2.5, snaps: [0], tone: () => "dark" },
  // title · portrait arrives · 4 paragraphs · closing frame
  about: {
    screens: WHO_RANGE + 1,
    snaps: [0, WHO.card, whoBeat(0), whoBeat(1), whoBeat(2), whoBeat(3), 1],
    tone: (p) => (p < WHO_DARK_AT ? "light" : "dark"),
  },
  // headline · one beat per skill
  expertise: {
    screens: 7.5,
    snaps: [0, 0.32, 0.545, 0.725, 0.92],
    tone: (p) => (p < 0.13 ? "light" : "dark"), // the curtain reaches the nav row at the end of its rise (0.14)
  },
  // one sentence crossing a light page: start · two rests on the way · the full stop
  statement: {
    screens: 5,
    snaps: [0, 0.33, 0.64, 1],
    tone: () => "light",
  },
  // title · one beat per project
  work: {
    screens: 12,
    snaps: [0, 0.235, 0.455, 0.675, 0.92],
    tone: (p) => (p < 0.11 ? "light" : "dark"), // the curtain reaches the nav row at the end of its rise (0.12)
  },
  // intro over the photo · final frame
  // the photo → card move is a 2 s timed play (see ContactSequence), so the scroll only has to trigger it
  contact: {
    screens: 2.5,
    snaps: [0, 1],
    tone: () => (contactPlay.at < 0.2 ? "dark" : "light"),
  },
};

/** Where each nav item lands: the first frame that says what the section is. */
export const NAV_TARGETS = {
  index: ["hero", 0],
  about: ["about", whoBeat(0)],
  work: ["work", 0.235],
  contact: ["contact", 1],
} as const satisfies Record<string, readonly [SectionId, number]>;
export type NavId = keyof typeof NAV_TARGETS;

export function sectionEl(id: SectionId) {
  return document.querySelector<HTMLElement>(`[data-section="${id}"]`);
}

/*
 * Geometry is cached: the nav reads it on every scroll frame, and measuring
 * there (after Motion has written transforms) would force a style recalc per
 * frame. Sections are sized in vh, so only a resize can change it.
 */
let cache: Partial<Record<SectionId, { top: number; range: number }>> | null = null;
if (typeof window !== "undefined") window.addEventListener("resize", () => (cache = null));

function geometry(id: SectionId) {
  if (!cache) cache = {};
  let g = cache[id];
  if (!g) {
    const el = sectionEl(id);
    if (!el) return null;
    g = { top: el.getBoundingClientRect().top + window.scrollY, range: Math.max(0, el.offsetHeight - stageHeight()) };
    cache[id] = g;
  }
  return g;
}

/** Document y of a section at pinned progress `p`. */
export function sectionY(id: SectionId, p = 0) {
  const g = geometry(id);
  return g ? g.top + p * g.range : 0;
}

/** All resting beats on the page, in document y, ascending. */
export function snapPoints() {
  return ORDER.flatMap((id) => SECTIONS[id].snaps.map((p) => sectionY(id, p)));
}

/**
 * Tone under the nav row (`row` px below the viewport top) at scroll `y`.
 * The section that arrives later wins, because it slides over the one before.
 */
export function toneAt(y: number, row: number): Tone {
  let hit: { id: SectionId; p: number } = { id: "hero", p: 0 };
  for (const id of ORDER) {
    const g = geometry(id);
    if (!g || g.top > y + row) break;
    hit = { id, p: g.range ? Math.min(1, Math.max(0, (y - g.top) / g.range)) : 0 };
  }
  return SECTIONS[hit.id].tone(hit.p);
}

/** Which nav item is current at scroll position `y`. */
export function navAt(y: number): NavId {
  const lead = stageHeight() * 0.5;
  if (y < sectionY("about") - lead) return "index";
  if (y < sectionY("work") - lead) return "about";
  if (y < sectionY("contact") - lead) return "work";
  return "contact";
}
