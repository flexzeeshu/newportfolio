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

export type SectionId = "hero" | "about" | "expertise" | "work" | "contact";
/** Tone of the background under the nav: "light" → nav draws dark ink. */
export type Tone = "light" | "dark";

type Spec = {
  /** container height in screens (the stage itself is one of them) */
  screens: number;
  /** resting beats, in pinned progress */
  snaps: number[];
  tone: (p: number) => Tone;
};

export const ORDER: SectionId[] = ["hero", "about", "expertise", "work", "contact"];

export const SECTIONS: Record<SectionId, Spec> = {
  hero: { screens: 2.5, snaps: [0], tone: () => "dark" },
  // title · portrait arrives · 4 paragraphs · closing frame
  about: {
    screens: 9,
    snaps: [0, 0.175, 0.485, 0.595, 0.705, 0.815, 1],
    tone: (p) => (p < 0.355 ? "light" : "dark"),
  },
  // headline · one beat per skill
  expertise: {
    screens: 7.5,
    snaps: [0, 0.32, 0.545, 0.725, 0.92],
    tone: (p) => (p < 0.112 ? "light" : "dark"),
  },
  // title · one beat per project
  work: {
    screens: 12,
    snaps: [0, 0.235, 0.455, 0.675, 0.92],
    tone: (p) => (p < 0.084 ? "light" : "dark"),
  },
  // intro over the photo · final frame
  contact: {
    screens: 4.5,
    snaps: [0, 1],
    tone: (p) => (p < 0.2 ? "dark" : "light"),
  },
};

/** Where each nav item lands: the first frame that says what the section is. */
export const NAV_TARGETS = {
  index: ["hero", 0],
  about: ["about", 0.485],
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
