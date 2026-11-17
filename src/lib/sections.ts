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

export type SectionId = "hero" | "about" | "statement" | "work" | "contact";
/** Tone of the background under the nav: "light" → nav draws dark ink. */
export type Tone = "light" | "dark";

type Spec = {
  /** container height in screens (the stage itself is one of them) */
  screens: number;
  /** resting beats, in pinned progress */
  snaps: number[];
  tone: (p: number) => Tone;
};

export const ORDER: SectionId[] = ["hero", "about", "statement", "work", "contact"];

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
 * "The stuff I'm good at" plays in the SAME pinned stage, straight after Who's
 * closing frame, so the portrait can travel into its headline with no seam
 * (two sticky stages can't hand an element across without a jump).
 *
 * The hand-off itself is not scrubbed: a little scroll past the closing frame
 * starts it and it plays through on its own clock (REVEAL, below), like the
 * reference prototype, so there is never a stretch where the page waits for
 * more scrolling. Afterwards the scroll only steps through the skills.
 *
 * In screens of scroll after the closing frame (0 = closing frame):
 *   0.1   the hand-off + reveal plays (back above 0.05 it rewinds)
 *   1.0   resting beat: label, list, "Product design" and its image
 *   1.8 … one beat per remaining skill
 */
export const EXP = {
  on: 0.1,
  off: 0.05,
  /** scrolled this far back into Who while a rewind is still running: it snaps home */
  home: -0.25,
  rest: 1.0,
  /** skill k + 1 becomes active over [beats[k], beats[k] + step] (skill 0 arrives active, with the reveal) */
  beats: [1.8, 2.95, 4.1],
  step: 0.65,
  end: 5.25,
};

/**
 * The timed hand-off, in seconds:
 *
 *   0     the closing sentence leaves; the dark page closes in on the portrait,
 *         sides first, then top and bottom: a dark card on a light page
 *   0.15  the card drifts to the gap between "I'm" and "good"
 *   0.7   the two halves slide in from the sides and hug the card while it
 *         shrinks into the gap; the words close up behind it
 *   1.65  the page turns black: a curtain rises, the headline inverts at its edge
 *   2.2   the headline shrinks into the list's label (blurred while it moves)
 *   2.6   the skills rise, "Product design" steps forward
 *   3.0   the image rises from below, then its one-liner
 */
export const REVEAL = {
  out: [0, 0.3] as [number, number],
  sidesIn: [0, 0.6] as [number, number],
  endsIn: [0.15, 0.75] as [number, number],
  drift: [0.15, 0.95] as [number, number],
  words: [0.7, 1.3] as [number, number],
  sink: [0.75, 1.5] as [number, number],
  curtain: [1.65, 2.05] as [number, number],
  shrink: [2.2, 2.75] as [number, number],
  list: [2.6, 3.05] as [number, number],
  first: [2.75, 3.1] as [number, number],
  image: [3.0, 3.7] as [number, number],
  copy: [3.4, 3.8] as [number, number],
  total: 3.8,
  rewind: 1.8, // × speed going back
};

/** Seconds into the hand-off. ExpertiseSequence writes it every frame of the play and fires "portfolio:expertise" so the nav re-reads its tone. */
export const expertisePlay = { at: 0 };
export function setExpertisePlay(at: number) {
  if (at === expertisePlay.at) return;
  expertisePlay.at = at;
  window.dispatchEvent(new Event("portfolio:expertise"));
}
export const ABOUT_RANGE = WHO_RANGE + EXP.end;
/** Who's own progress (0 → 1, the closing frame) from the shared pinned progress */
export const whoProgress = (p: number) => Math.min(1, (p * ABOUT_RANGE) / WHO_RANGE);
/** Screens past Who's closing frame (negative before it) from the shared pinned progress */
export const expScreens = (p: number) => p * ABOUT_RANGE - WHO_RANGE;
const fromWho = (p: number) => (p * WHO_RANGE) / ABOUT_RANGE;
const fromExp = (e: number) => (WHO_RANGE + e) / ABOUT_RANGE;

// nav ink: light page from when the dark page's sides have cleared the logo and the links
// (the sides close in first), until the curtain reaches the nav row
const REVEAL_LIGHT_AT = 0.37; // measured: 0.31–0.36 s from ultrawide to 16:10
const REVEAL_DARK_AT = REVEAL.curtain[0] + (REVEAL.curtain[1] - REVEAL.curtain[0]) * 0.9;
const expBeat = (k: number) => EXP.beats[k] + EXP.step + 0.2;

/**
 * Selected Work is authored in its own scene units, `V` (0 → 1; the project
 * beats sit at 0.1 · 0.3 · 0.52 · 0.74, see WorkSequence). Its opening, up to
 * the first project having fully arrived (`intro`), is not scrubbed: once
 * "Selected Work" has risen on the light page the pin starts a timed play
 * (`perSecond` scene units a second, ~2 s), like the Expertise hand-off: the
 * page turns black, the heading becomes the label, the first project wipes
 * in. The scroll keeps its old pace for everything after (`later` screens per
 * scene unit), and gets only a short stretch (`rest` screens) for the opening.
 */
export const WORK = {
  intro: 0.23,
  perSecond: 1 / 9,
  rest: 0.55,
  later: 11,
  /** back this far into the slide-in (scene units, the seam is -1 → 0) a running rewind snaps home */
  home: -0.3,
  /** the rewind starts once the heading starts going back down */
  off: -0.04,
};
const WORK_RANGE = WORK.rest + (1 - WORK.intro) * WORK.later;
/** Scene units reached by the scroll alone at pinned progress `p` (the opening part is the timed play's to draw). */
export function workScrollV(p: number) {
  const x = p * WORK_RANGE;
  return x <= WORK.rest ? (x / WORK.rest) * WORK.intro : WORK.intro + (x - WORK.rest) / WORK.later;
}
/** Pinned progress at which the scroll reaches scene units `v`. */
const workP = (v: number) => (v <= WORK.intro ? (v / WORK.intro) * WORK.rest : WORK.rest + (v - WORK.intro) * WORK.later) / WORK_RANGE;

/** How far the timed opening of Selected Work is, in scene units; WorkSequence writes it and fires "portfolio:work". */
export const workPlay = { at: 0 };
export function setWorkPlay(at: number) {
  if (at === workPlay.at) return;
  workPlay.at = at;
  window.dispatchEvent(new Event("portfolio:work"));
}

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
  // Who I am: title · portrait arrives · 4 paragraphs · closing frame
  // then the stuff I'm good at: headline · one beat per skill
  about: {
    screens: ABOUT_RANGE + 1,
    snaps: [
      ...[0, WHO.card, whoBeat(0), whoBeat(1), whoBeat(2), whoBeat(3), 1].map(fromWho),
      ...[EXP.rest, expBeat(0), expBeat(1), expBeat(2)].map(fromExp),
    ],
    tone: (p) => {
      const e = expScreens(p);
      const t = expertisePlay.at;
      // a rewind still running just above the closing frame keeps drawing the hand-off
      if (e < 0 && t <= 0) return whoProgress(p) < WHO_DARK_AT ? "light" : "dark";
      return t >= REVEAL_LIGHT_AT && t < REVEAL_DARK_AT ? "light" : "dark";
    },
  },
  // one sentence crossing a light page: start · two rests on the way · the full stop
  statement: {
    screens: 5,
    snaps: [0, 0.33, 0.64, 1],
    tone: () => "light",
  },
  // one beat per project (the light heading plays straight on into the first one, so it is not a beat of its own)
  work: {
    screens: WORK_RANGE + 1,
    snaps: [0.235, 0.455, 0.675, 0.92].map(workP),
    // the curtain (0.02 → 0.07 of the opening) reaches the nav row at the end of its rise
    tone: () => (workPlay.at < 0.065 ? "light" : "dark"),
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
  about: ["about", fromWho(whoBeat(0))],
  work: ["work", workP(0.235)],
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
