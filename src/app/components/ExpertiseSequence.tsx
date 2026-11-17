import { animate, cubicBezier, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { STAGE_H, STAGE_W, useStageScale, useViewport } from "../../lib/hooks";
import { easeInOut, easeSoft, useGlide, usePromote } from "../../lib/motion";
import { EXPERTISE_MEDIA } from "../../lib/media";
import { EXP, REVEAL, setExpertisePlay } from "../../lib/sections";
import { Curtain, StageCanvas } from "./Stage";
import { CompactClosing, DESK, DeskClosing, INK, Portrait, RATIO, compactGeom } from "./WhoSequence";

/* ════════════════════════════════════════════════════════════════════
 * THE STUFF I'M GOOD AT
 *
 * Plays in the same pinned stage as "Who I am", straight after its closing
 * frame, and starts from an exact copy of that frame (portrait, sentence,
 * dark page). Two clocks drive it:
 *
 * `c`, the hand-off: seconds, started by a little scroll past the closing
 * frame and played through on its own, like the reference prototype
 * (`REVEAL` in lib/sections.ts)
 *   0     the sentence leaves; the dark page closes in on the portrait,
 *         sides first, then top and bottom: a dark card on a light page
 *   0.15  the card drifts to the gap between "I'm" and "good"
 *   0.7   the halves slide in from both sides and hug the card while it
 *         shrinks into the gap; the words close up behind it
 *   1.65  the page turns black: a curtain rises, the headline inverts at its edge
 *   2.2   the headline shrinks into the list's label (blurred while it moves)
 *   2.6   the skills rise, "Product design" steps forward
 *   3.0   the image rises from below, then its one-liner
 *
 * `e`, the scroll: screens past the closing frame (`EXP`)
 *   1.8 … one beat per remaining skill: the active row steps forward, the
 *         film strip advances, the one-liner swaps
 *
 * Being timed, the hand-off has the same pace however the page is scrolled
 * and never waits on more scrolling; scrolling back rewinds it.
 *
 * The dark page is one solid box behind the portrait, stretched (scaleX /
 * scaleY) to cover the screen and released back to the card's size, so the
 * whole hand-off is transforms and opacity only.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const SKILLS = ["Product design", "UX Strategy", "Brand & Visual Identity", "Growth-Focused Design"];
const ALTS = SKILLS;
const COPY = [
  "Making products feel intuitive before they need explaining.",
  "Fixing friction, confusion, and “what the hell am I supposed to click?”",
  "Visual systems with personality, presence, and something worth remembering.",
  "Design decisions built to grab attention, shape behavior, and actually move things forward.",
];

const { beats: B, step: STEP } = EXP;
const DIM = 0.42;

/** timed moves that arrive (skills, image): quick off the mark, long soft landing */
const rise = cubicBezier(0.4, 0, 0.2, 1);

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const prog = (v: number, [a, b]: [number, number]) => clamp01((v - a) / (b - a));
/** eased 0 → 1 progress of `v` through `range` */
const soft = (v: number, r: [number, number]) => easeSoft(prog(v, r));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** A value computed from `m` and the current viewport, never stale after a resize. */
function useLive<R>(m: P, fn: (v: number, vw: number, vh: number, sh: number) => R) {
  const vp = useViewport();
  const ref = useRef(vp);
  ref.current = vp;
  return useTransform(m, (v) => fn(v, ref.current.w, ref.current.h, ref.current.sh));
}

/** Scale (per axis) at which a box of half-size hw × hh centred on (cx, cy) covers [x0, x1] × [y0, y1]. */
function cover(cx: number, cy: number, hw: number, hh: number, x0: number, x1: number, y0: number, y1: number) {
  const sx = (Math.max(cx - x0, x1 - cx) / Math.max(hw, 1e-3)) * 1.02;
  const sy = (Math.max(cy - y0, y1 - cy) / Math.max(hh, 1e-3)) * 1.02;
  return { sx: Math.max(1, sx), sy: Math.max(1, sy) };
}

/* ───────────────────────── the hand-off clock ───────────────────────── */

/**
 * Seconds into the hand-off. Plays forward once the scroll passes `EXP.on`,
 * rewinds above `EXP.off`, and snaps home if the page is scrolled well back
 * into Who while a rewind is still running. Landing deep in the section (a
 * reload, a nav jump) shows the finished state straight away.
 */
export function useRevealClock(e: P) {
  const clock = useMotionValue(0);
  const reduce = useReducedMotion();
  const dir = useRef<"in" | "out">("out");
  const run = useRef<{ stop: () => void } | null>(null);

  const go = (to: number) => {
    run.current?.stop();
    const from = clock.get();
    const duration = Math.abs(to - from) / (to > from ? 1 : REVEAL.rewind);
    if (reduce || duration < 0.01) clock.set(to);
    else run.current = animate(clock, to, { duration, ease: "linear" });
  };
  const check = (v: number) => {
    if (v >= EXP.on && dir.current !== "in") {
      dir.current = "in";
      go(REVEAL.total);
    } else if (v < EXP.off && dir.current === "in") {
      dir.current = "out";
      go(0);
    }
    if (v < EXP.home && clock.get() > 0) {
      run.current?.stop();
      clock.set(0);
    }
  };
  useMotionValueEvent(e, "change", check);
  useEffect(() => {
    const v = e.get();
    if (v > EXP.rest) {
      dir.current = "in";
      clock.set(REVEAL.total);
    } else check(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotionValueEvent(clock, "change", setExpertisePlay);
  useEffect(
    () => () => {
      run.current?.stop();
      setExpertisePlay(0);
    },
    []
  );
  return clock;
}

/** 0 → 1 through a timed move */
const timed = (c: number, r: [number, number], ease: (t: number) => number = easeInOut) => ease(prog(c, r));

/* ───────────────────────── shared beats ───────────────────────── */

/** How far skill k is "on": the first arrives with the reveal, the rest on the scroll; each hands over to the next. */
function skillOn(k: number, v: number, t: number) {
  const on = k === 0 ? timed(t, REVEAL.first, rise) : soft(v, [B[k - 1], B[k - 1] + STEP]);
  const off = k < 3 ? soft(v, [B[k], B[k] + STEP]) : 0;
  return on * (1 - off);
}

function Skill({ e, c, k, shift, className }: { e: P; c: P; k: number; shift: number; className: string }) {
  const opacity = useTransform([e, c], ([v, t]: number[]) => DIM + (1 - DIM) * skillOn(k, v, t));
  const x = useTransform([e, c], ([v, t]: number[]) => shift * skillOn(k, v, t));
  return (
    <motion.p className={className} style={{ opacity, x }}>
      {SKILLS[k]}
    </motion.p>
  );
}

/** One-liner k: in after the previous one has left, out before the next arrives. */
function copyIn(k: number, v: number, t: number) {
  return k === 0 ? timed(t, REVEAL.copy, rise) : soft(v, [B[k - 1] + STEP / 2, B[k - 1] + STEP]);
}
function copyOut(k: number, v: number) {
  return k < 3 ? soft(v, [B[k], B[k] + STEP / 2]) : 0;
}

function CopyLine({ e, c, k, className }: { e: P; c: P; k: number; className: string }) {
  const opacity = useTransform([e, c], ([v, t]: number[]) => copyIn(k, v, t) * (1 - copyOut(k, v)));
  const y = useTransform([e, c], ([v, t]: number[]) => 16 * (1 - copyIn(k, v, t)) - 16 * copyOut(k, v));
  return (
    <motion.p className={`col-start-1 row-start-1 ${className}`} style={{ opacity, y }}>
      {COPY[k]}
    </motion.p>
  );
}

/** film strip: four stacked images, one step per skill */
function Film({ e, c, sizes, className }: { e: P; c: P; sizes: string; className: string }) {
  const y = useGlide(e, [B[0], B[0] + STEP, B[1], B[1] + STEP, B[2], B[2] + STEP], ["0%", "-25%", "-25%", "-50%", "-50%", "-75%"]);
  const promote = usePromote(c, REVEAL.image[0] - 0.2, Infinity);
  return (
    <div className={`relative overflow-hidden rounded-lg bg-[#1a1a1a] ${className}`}>
      <motion.div className="absolute inset-x-0 top-0 h-[400%]" style={{ y, willChange: promote }}>
        {EXPERTISE_MEDIA.map((m, i) => (
          <img key={i} src={m.src} srcSet={m.srcSet} sizes={sizes} alt={ALTS[i]} className="block h-1/4 w-full object-cover" decoding="async" draggable={false} />
        ))}
      </motion.div>
    </div>
  );
}

/** The closing sentence of "Who I am", leaving first. */
function useSentenceOut(c: P) {
  return {
    opacity: useTransform(c, (t) => 1 - timed(t, REVEAL.out)),
    y: useTransform(c, (t) => -24 * timed(t, REVEAL.out)),
  };
}

/** `will-change` on the card around the hand-off (from just before the closing frame until it has sunk). */
function useCardPromote(e: P, c: P) {
  return useTransform([e, c], ([v, t]: number[]) => (v > -0.15 && t < REVEAL.sink[1] + 0.05 ? "transform" : "auto"));
}

/**
 * The portrait card and the dark page around it. `base` is the card's size at
 * the closing frame; the card is moved with translate + scale from there, and
 * the dark box behind it is stretched per axis to cover the screen, then let
 * go back to the card's own edges.
 */
function Card({ base, x, y, scale, sx, sy, promote }: { base: { w: number; h: number }; x: P; y: P; scale: P; sx: P; sy: P; promote: MotionValue<string> }) {
  return (
    <motion.div className="absolute left-0 top-0" style={{ width: base.w, height: base.h, x, y, scale, transformOrigin: "0 0", willChange: promote }}>
      <motion.div aria-hidden className="absolute inset-0" style={{ background: INK, scaleX: sx, scaleY: sy, willChange: promote }} />
      <div className="absolute inset-0 overflow-hidden">
        <Portrait />
      </div>
    </motion.div>
  );
}

/** Blur while the headline travels into its label: none at rest, a few px mid-move. */
const blurAt = (k: number, peak: number) => {
  const b = peak * Math.sin(Math.PI * k);
  return b < 0.05 ? "none" : `blur(${b.toFixed(2)}px)`;
};

/* ───────────────────────── Desktop stage ───────────────────────── */

const CLOSE = DESK[5]; // the portrait's box in Who's closing frame
const DESK_BASE = { w: CLOSE.w, h: CLOSE.w / RATIO };
const HEAD_LEFT = 1067; // right edge of "The stuff I'm" (it is right-aligned to this x)
const HEAD_RIGHT = 1090; // left edge of "good at."
const GAP_X = (HEAD_LEFT + HEAD_RIGHT) / 2;
const GAP_Y = 537; // optical centre of the 132px headline: ascenders at 485, baselines 585 / 590
const WORD_GAP = (HEAD_RIGHT - HEAD_LEFT) / 2;
const DRIFT_W = 500; // card width once it has left the closing frame
const HUG = 18; // extra room either side of the card while it is big

/** the card at `t` seconds into the hand-off, in stage px */
function deskCard(t: number) {
  const d = timed(t, REVEAL.drift);
  const k = timed(t, REVEAL.sink);
  const cx = mix(CLOSE.x + DESK_BASE.w / 2, GAP_X, d);
  const cy = mix(mix(CLOSE.y + DESK_BASE.h / 2, 556, d), GAP_Y, k);
  const w = mix(DESK_BASE.w, DRIFT_W, d) * (1 - k);
  return { cx, cy, w };
}

/** room either side of the gap's centre: the card, plus a little air that closes as it shrinks */
const deskGap = (w: number) => w / 2 + WORD_GAP + HUG * Math.min(1, w / DRIFT_W);

/** letterbox margins of the stage in this viewport, in stage px */
function deskMargins(vw: number, vh: number) {
  const k = Math.min(vw / STAGE_W, vh / STAGE_H);
  return { side: Math.max(0, (vw / k - STAGE_W) / 2), top: Math.max(0, (vh / k - STAGE_H) / 2) };
}

/** x of both halves: in from past the screen edges, hugging the card while it sinks into the gap */
function deskWordsX(t: number, vw: number, vh: number) {
  const { side } = deskMargins(vw, vh);
  const g0 = deskGap(deskCard(REVEAL.words[0]).w);
  const offL = GAP_X - g0 + side + 60; // "The stuff I'm" ends past the left edge of the screen
  const offR = STAGE_W + side + 60 - (GAP_X + g0); // "good at." starts past the right edge
  const a = 1 - timed(t, REVEAL.words);
  const g = deskGap(deskCard(t).w);
  return { left: GAP_X - g - offL * a, right: GAP_X + g + offR * a };
}

type Head = { leftX: P; rightX: P; leftY: P; rightY: P; scale: P; filter: MotionValue<string> };

function useDeskHead(c: P): Head {
  // the words slide in hugging the card, then the formed headline travels to the label
  const shrink = (t: number) => timed(t, REVEAL.shrink);
  return {
    leftX: useLive(c, (t, vw, vh) => mix(deskWordsX(t, vw, vh).left, 1278, shrink(t))),
    rightX: useLive(c, (t, vw, vh) => mix(deskWordsX(t, vw, vh).right, 1295, shrink(t))),
    leftY: useTransform(c, (t) => mix(462, 378, shrink(t))),
    rightY: useTransform(c, (t) => mix(467, 383, shrink(t))),
    scale: useTransform(c, (t) => mix(1, 48 / 132, shrink(t))),
    filter: useTransform(c, (t) => blurAt(shrink(t), 6)),
  };
}

function DeskHeadline({ h, strong, weak }: { h: Head; strong: string; weak: string }) {
  const cls =
    "absolute left-0 top-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[132px] font-black capitalize leading-[1.1] tracking-[-0.02em]";
  return (
    <StageCanvas>
      <motion.p
        className={`${cls} -translate-x-full text-right`}
        style={{ x: h.leftX, y: h.leftY, scale: h.scale, filter: h.filter, color: strong, transformOrigin: "100% 0" }}
      >
        The stuff I'm
      </motion.p>
      <motion.p className={cls} style={{ x: h.rightX, y: h.rightY, scale: h.scale, filter: h.filter, color: weak, transformOrigin: "0 0" }}>
        good at.
      </motion.p>
    </StageCanvas>
  );
}

function ExpertiseStage({ e, c }: { e: P; c: P }) {
  const scale = useStageScale();
  const head = useDeskHead(c);
  const sentence = useSentenceOut(c);

  const cardX = useTransform(c, (t) => {
    const k = deskCard(t);
    return k.cx - k.w / 2;
  });
  const cardY = useTransform(c, (t) => {
    const k = deskCard(t);
    return k.cy - k.w / RATIO / 2;
  });
  const cardScale = useTransform(c, (t) => deskCard(t).w / DESK_BASE.w);
  const darkX = useLive(c, (t, vw, vh) => {
    const k = deskCard(t);
    const m = deskMargins(vw, vh);
    return mix(cover(k.cx, k.cy, k.w / 2, k.w / RATIO / 2, -m.side, STAGE_W + m.side, -m.top, STAGE_H + m.top).sx, 1, timed(t, REVEAL.sidesIn));
  });
  const darkY = useLive(c, (t, vw, vh) => {
    const k = deskCard(t);
    const m = deskMargins(vw, vh);
    return mix(cover(k.cx, k.cy, k.w / 2, k.w / RATIO / 2, -m.side, STAGE_W + m.side, -m.top, STAGE_H + m.top).sy, 1, timed(t, REVEAL.endsIn));
  });
  const cardPromote = useCardPromote(e, c);
  const cardOn = useTransform(c, (t) => (t < REVEAL.sink[1] ? 1 : 0));

  const skillsY = useTransform(c, (t) => mix(1191, 466, timed(t, REVEAL.list, rise)));
  // the image (and its one-liner) rises from below the screen
  const bodyY = useLive(c, (t, vw, vh) => mix(STAGE_H + deskMargins(vw, vh).top + 40 - 407, 0, timed(t, REVEAL.image, rise)));
  const bodyOn = useTransform(c, (t) => (t <= REVEAL.image[0] ? 0 : 1));

  return (
    <>
      <StageCanvas>
        <motion.div className="absolute inset-0" style={{ opacity: cardOn }}>
          <Card base={DESK_BASE} x={cardX} y={cardY} scale={cardScale} sx={darkX} sy={darkY} promote={cardPromote} />
        </motion.div>
      </StageCanvas>

      <DeskHeadline h={head} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={c} range={REVEAL.curtain} color="#0c0c0c" ease={easeInOut}>
        <DeskHeadline h={head} strong="#fffff9" weak="#6f6f6c" />
      </Curtain>

      <StageCanvas>
        <motion.div className="absolute left-[1006px] top-0 flex flex-col gap-5" style={{ y: skillsY }}>
          {SKILLS.map((_, k) => (
            <Skill
              key={k}
              e={e}
              c={c}
              k={k}
              shift={28}
              className="whitespace-nowrap font-['Satoshi',sans-serif] text-[64px] font-bold capitalize leading-[1.1] tracking-[-1.28px] text-white"
            />
          ))}
        </motion.div>

        <motion.div className="absolute left-[247px] top-[407px] w-[593px]" style={{ y: bodyY, opacity: bodyOn }}>
          <Film e={e} c={c} sizes={`${Math.round(593 * scale)}px`} className="h-[417px] w-[593px]" />
          <div className="mt-[28px] grid">
            {COPY.map((_, k) => (
              <CopyLine key={k} e={e} c={c} k={k} className="font-['Satoshi',sans-serif] text-[32px] capitalize leading-[1.15] tracking-[-0.64px] text-white" />
            ))}
          </div>
        </motion.div>

        <DeskClosing fade={sentence} />
      </StageCanvas>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait / short landscape) ───────────────────────── */

const LABEL_SCALE = 0.46; // the headline's size once it has settled into a label
const COMPACT_HUG = 14;

/**
 * Compact card path, in viewport px: from Who's closing box to the centre of
 * the screen, between the two stacked lines of the headline, then down to
 * nothing. `sh` is the always-visible height the headline is centred in.
 */
function compactCard(t: number, vw: number, vh: number, sh: number) {
  const fin = compactGeom(vw, vh).boxes[5];
  const h0 = fin.w / RATIO;
  const w1 = Math.min(fin.w, vw * 0.42, sh * 0.34 * RATIO);
  const d = timed(t, REVEAL.drift);
  const k = timed(t, REVEAL.sink);
  const cx = mix(fin.x + fin.w / 2, vw / 2, d);
  const cy = mix(fin.y + h0 / 2, sh / 2, d);
  const w = mix(fin.w, w1, d) * (1 - k);
  return { cx, cy, w, w0: fin.w, w1 };
}

/** half the gap the two lines open for the card (0 once it has gone) */
function compactGap(t: number, vw: number, vh: number, sh: number) {
  const k = compactCard(t, vw, vh, sh);
  return k.w / RATIO / 2 + COMPACT_HUG * Math.min(1, k.w / k.w1);
}

function CompactHeadline({ c, strong, weak, y }: { c: P; strong: string; weak: string; y: MotionValue<number> }) {
  const lx = useTransform(c, (t) => `${-110 * (1 - timed(t, REVEAL.words))}vw`);
  const rx = useTransform(c, (t) => `${110 * (1 - timed(t, REVEAL.words))}vw`);
  const ly = useLive(c, (t, vw, vh, sh) => -compactGap(t, vw, vh, sh));
  const ry = useLive(c, (t, vw, vh, sh) => compactGap(t, vw, vh, sh));
  const scale = useTransform(c, (t) => mix(1, LABEL_SCALE, timed(t, REVEAL.shrink)));
  const filter = useTransform(c, (t) => blurAt(timed(t, REVEAL.shrink), 4));
  return (
    <div className="absolute inset-x-0 top-0 h-[100svh]">
      <motion.div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))]"
        style={{ y, scale, filter, transformOrigin: "50% 50%" }}
      >
        <div className="flex flex-col items-center text-center font-['Satoshi',sans-serif] text-[clamp(44px,min(13vw,10svh),120px)] font-black capitalize leading-[1.08] tracking-[-0.03em]">
          <motion.p className="whitespace-nowrap" style={{ x: lx, y: ly, color: strong }}>
            The stuff I'm
          </motion.p>
          <motion.p className="whitespace-nowrap" style={{ x: rx, y: ry, color: weak }}>
            good at.
          </motion.p>
        </div>
      </motion.div>
    </div>
  );
}

/*
 * Landscape (short phones, and 4:3 tablets / small laptop windows): the image sits beside the list.
 * The settled label and the body are placed as one group, centred in the screen height below the
 * nav row, so a tall landscape screen doesn't leave its bottom third empty. The body's height is
 * measured (it depends on the type sizes), the label's is known from its font size.
 */
const NAV_ROOM = 76; // px kept clear for the nav row
function useLandGroup(land: boolean, w: number, h: number) {
  const body = useRef<HTMLDivElement>(null);
  const [bodyH, setBodyH] = useState(0);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !land) return;
    const ro = new ResizeObserver(() => setBodyH(el.offsetHeight));
    ro.observe(el);
    setBodyH(el.offsetHeight);
    return () => ro.disconnect();
  }, [land]);
  const font = Math.min(120, Math.max(44, Math.min(0.13 * w, 0.1 * h)));
  const labelH = font * 2 * 1.08 * LABEL_SCALE;
  const gap = Math.min(28, Math.max(12, 0.03 * h));
  const groupH = labelH + gap + bodyH;
  const top = Math.max(NAV_ROOM, (h - groupH) / 2);
  return { body, labelY: top + labelH / 2 - h / 2, bodyTop: top + labelH + gap };
}

function ExpertiseCompact({ e, c }: { e: P; c: P }) {
  const { w, h, sh } = useViewport();
  // landscape: image beside the list, the stacked layout is taller than the screen
  const land = w / h >= 1;
  const sentence = useSentenceOut(c);
  const landRef = useRef(land);
  landRef.current = land;

  const fin = compactGeom(w, h).boxes[5];
  const base = { w: fin.w, h: fin.w / RATIO };
  const cardX = useLive(c, (t, vw, vh, s) => {
    const k = compactCard(t, vw, vh, s);
    return k.cx - k.w / 2;
  });
  const cardY = useLive(c, (t, vw, vh, s) => {
    const k = compactCard(t, vw, vh, s);
    return k.cy - k.w / RATIO / 2;
  });
  const cardScale = useLive(c, (t, vw, vh, s) => {
    const k = compactCard(t, vw, vh, s);
    return k.w / k.w0;
  });
  const darkX = useLive(c, (t, vw, vh, s) => {
    const k = compactCard(t, vw, vh, s);
    return mix(cover(k.cx, k.cy, k.w / 2, k.w / RATIO / 2, 0, vw, 0, vh).sx, 1, timed(t, REVEAL.sidesIn));
  });
  const darkY = useLive(c, (t, vw, vh, s) => {
    const k = compactCard(t, vw, vh, s);
    return mix(cover(k.cx, k.cy, k.w / 2, k.w / RATIO / 2, 0, vw, 0, vh).sy, 1, timed(t, REVEAL.endsIn));
  });
  const cardPromote = useCardPromote(e, c);
  const cardOn = useTransform(c, (t) => (t < REVEAL.sink[1] ? 1 : 0));

  // the list and the image arrive with the reveal: the list first, the image rising behind it
  const bodyOpacity = useTransform(c, (t) => timed(t, REVEAL.list, rise));
  const bodyY = useLive(c, (t, _, __, s) => mix(s * 0.1, 0, timed(t, [REVEAL.shrink[0], REVEAL.list[1]], rise)));
  // beside the list (landscape) the image rises from below the screen; above it (portrait) a long
  // rise would sweep across the skills, so there it comes up a short way and fades in
  const filmY = useLive(c, (t, _, __, s) => mix(landRef.current ? s * 0.6 : 56, 0, timed(t, REVEAL.image, rise)));
  const filmOn = useTransform(c, (t) => (landRef.current ? (t <= REVEAL.image[0] ? 0 : 1) : timed(t, REVEAL.image, rise)));
  // laid out in the always-visible height (the headline box is 100svh tall)
  const group = useLandGroup(land, w, sh);
  const labelY = useRef(group.labelY);
  labelY.current = group.labelY;
  // settles as a label just under the nav row (portrait), or atop the centred group (landscape)
  const y = useLive(c, (t, _, __, s) => mix(0, landRef.current ? labelY.current : -0.36 * s, timed(t, REVEAL.shrink)));

  return (
    <>
      <motion.div className="absolute inset-0" style={{ opacity: cardOn }}>
        <Card base={base} x={cardX} y={cardY} scale={cardScale} sx={darkX} sy={darkY} promote={cardPromote} />
      </motion.div>

      <CompactHeadline c={c} strong="#2c2c2c" weak="#aeaeae" y={y} />
      <Curtain p={c} range={REVEAL.curtain} color="#0c0c0c" ease={easeInOut}>
        <CompactHeadline c={c} strong="#fffff9" weak="#6f6f6c" y={y} />
      </Curtain>

      <motion.div
        ref={group.body}
        className={`absolute inset-x-0 mx-auto flex gap-[clamp(12px,3svh,28px)] px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))] ${land ? "max-w-[1200px] flex-row items-center gap-[5vw]" : "top-[21svh] max-w-[620px] flex-col"}`}
        style={{ opacity: bodyOpacity, y: bodyY, top: land ? group.bodyTop : undefined }}
      >
        <motion.div className={land ? "w-[40vw] shrink-0" : "w-full"} style={{ y: filmY, opacity: filmOn }}>
          <Film e={e} c={c} sizes={land ? "40vw" : "min(576px, 86vw)"} className={land ? "aspect-[593/417] max-h-[60svh] w-full" : "aspect-[593/417] max-h-[31svh] w-full"} />
        </motion.div>

        <div className={land ? "flex min-w-0 flex-1 flex-col gap-[3svh]" : "contents"}>
          <div className="flex flex-col gap-[0.35em] font-['Satoshi',sans-serif] text-[clamp(20px,min(7.4vw,4.4svh),48px)] font-bold capitalize leading-[1.08] tracking-[-0.02em] text-white">
            {SKILLS.map((_, k) => (
              <Skill key={k} e={e} c={c} k={k} shift={14} className="" />
            ))}
          </div>

          <div className="grid min-h-[3.8em] font-['Satoshi',sans-serif] text-[clamp(15px,min(4.4vw,2.6svh),24px)] capitalize leading-[1.25] tracking-[-0.01em] text-white/85">
            {COPY.map((_, k) => (
              <CopyLine key={k} e={e} c={c} k={k} className="text-pretty" />
            ))}
          </div>
        </div>
      </motion.div>

      <CompactClosing fade={sentence} />
    </>
  );
}

/**
 * The stuff I'm good at: `e` is screens of scroll past Who's closing frame,
 * `c` the hand-off clock (useRevealClock). Rendered over Who in the same
 * pinned stage (see AboutSequence), which owns the clock because it also
 * decides which of the two layers is showing.
 */
export function ExpertiseScene({ e, c, compact }: { e: P; c: P; compact: boolean }) {
  return compact ? <ExpertiseCompact e={e} c={c} /> : <ExpertiseStage e={e} c={c} />;
}
