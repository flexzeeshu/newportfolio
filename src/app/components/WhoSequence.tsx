import { motion, useTransform, type MotionValue } from "motion/react";
import type { CSSProperties } from "react";
import { useViewport, STAGE_W, STAGE_H } from "../../lib/hooks";
import { useKeyed, useGlide, useScrub, usePromote, easeSoft } from "../../lib/motion";
import { WHO } from "../../lib/sections";
import { StageCanvas } from "./Stage";
import imgPortrait from "../../assets/about-portrait.webp";

/* ════════════════════════════════════════════════════════════════════
 * WHO I AM
 *
 * The portrait is only 1122×1402, so it is never blown up to full bleed.
 * Instead the page goes dark *out of the photo*: its backdrop is near-black
 * (#010101), so a #010101 field that grows from behind the card reads as
 * the picture's own darkness flooding the page. The photo itself tops out
 * at roughly its native resolution (one stage-height tall), then drifts.
 *
 * The whole scene is authored in screens of scroll (see `WHO` in
 * lib/sections.ts), and every move uses the soft sine ease, because the
 * site's steep curve turns a big reveal into a flash:
 *
 *   0.4   portrait rises from below, title lifts        1.5 screens
 *   2.3   resting beat: title + small card
 *   2.7   title parts, card grows                       1.4
 *   4.1   dark field spreads out of the card            1.6
 *   5.0   portrait glides to its panel                  1.4  (lands with paragraph 1)
 *   6.0   four paragraphs, one at a time, never overlapping (in · hold · out)
 *  10.0   closing frame
 *
 * The opening is three moves in a row, each overlapping the next a little
 * instead of all firing at once: the card grows as the title parts, the
 * dark field spreads around the finished card, and only once the page is
 * mostly dark does the portrait travel to its panel. The flood stops at the
 * scale that exactly covers the screen, so every bit of the scroll range
 * is visible motion, never a dead tail after the page has gone black.
 *
 * Every value is a transform or an opacity.
 * ════════════════════════════════════════════════════════════════════ */

export const RATIO = 748 / 1024; // portrait panel w/h (the 1122×1402 photo is a touch wider: its sides are cropped, never its height)
export const INK = "#010101"; // the photo's own backdrop (sampled: 1,1,1), so the panel has no outline on the flooded page

/*
 * The backdrop already matches the page, but the shirt and shoulders (a few
 * levels lighter) run off the bottom and the lower sides of the panel, where
 * they would end in a hard cut. They are faded into the page over the last
 * stretch instead; the face and everything near it is untouched.
 */
const EDGE_FADE = `linear-gradient(to top, ${INK} 0%, rgba(1,1,1,0) 15%), linear-gradient(to right, ${INK} 0%, rgba(1,1,1,0) 7%, rgba(1,1,1,0) 93%, ${INK} 100%)`;

/** The portrait, filling the (clipping) box it is placed in. */
export function Portrait() {
  return (
    <>
      <img src={imgPortrait} alt="Portrait of Muhammad Zeeshan Arshad" width={1122} height={1402} className="h-full w-full object-cover" draggable={false} decoding="async" />
      <div aria-hidden className="absolute inset-0" style={{ background: EDGE_FADE }} />
    </>
  );
}

const { rise: RISE, open: OPEN, flood: BLEED, glide: GLIDE } = WHO;
const FADE_IN = [RISE[0], RISE[0] + (RISE[1] - RISE[0]) * 0.4]; // portrait fades in over the first part of its rise

const PARAS = [
  "I'm Muhammad Zeeshan Arshad a Google-Certified UX Designer with 4+ years of experience designing products, brands, and digital experiences that feel clear, useful, and actually human.",
  "Making complicated things feel ridiculously simple through thoughtful UX, product strategy, and visual systems built to reduce friction and create real impact.",
  "Blending UX, product thinking, visual identity, and growth-focused design into experiences people instantly understand and actually remember.",
  "Good design isn't decoration — it's direction, shaping how people feel, interact, trust, and connect with a product from the very first click.",
];

// portrait box keyframes (shared by both layouts)
const BOX_KEYS = [0, RISE[0], RISE[1], OPEN[0], OPEN[1], GLIDE[0], GLIDE[1], WHO.closeBox[0], WHO.closeBox[1]];
// box index per key: 0 below · 1 card · 2 grown · 3 panel · 4 drift · 5 closing
const BOX_AT = [0, 0, 1, 1, 2, 2, 3, 4, 5];

type P = MotionValue<number>;
export type Box = { x: number; y: number; w: number };

/** Moves a `baseW`-wide portrait through `boxes` with translate + scale (origin top-left). */
function usePortraitBox(p: P, boxes: (vw: number, vh: number) => Box[], baseW: (vw: number, vh: number) => number) {
  const pick = (f: (b: Box, vw: number, vh: number) => number) => (vw: number, vh: number) => {
    const b = boxes(vw, vh);
    return BOX_AT.map((i) => f(b[i], vw, vh));
  };
  const x = useKeyed(p, BOX_KEYS, pick((b) => b.x), easeSoft);
  const y = useKeyed(p, BOX_KEYS, pick((b) => b.y), easeSoft);
  const scale = useKeyed(p, BOX_KEYS, pick((b, vw, vh) => b.w / baseW(vw, vh)), easeSoft);
  return { x, y, scale };
}

/**
 * Scale at which a box centred on (cx, cy) just covers the whole `vw × vh`
 * viewport (plus 3% to be safe). The old fixed 9× overshot a 16:9 screen by
 * more than 2×, so the page was fully dark long before the move finished.
 */
function coverScale(cx: number, cy: number, w: number, h: number, vw: number, vh: number) {
  const dx = Math.max(cx, vw - cx);
  const dy = Math.max(cy, vh - cy);
  return Math.max((2 * dx) / w, (2 * dy) / h) * 1.03;
}

function Para({ p, i, className }: { p: P; i: number; className: string }) {
  const s = WHO.para + i * WHO.step;
  const keys = [s, s + WHO.paraIn, s + WHO.paraHold, s + WHO.paraOut];
  const opacity = useGlide(p, keys, [0, 1, 1, 0]);
  const y = useGlide(p, keys, [40, 0, 0, -40]);
  return (
    <motion.p className={`col-start-1 row-start-1 ${className}`} style={{ opacity, y }}>
      {PARAS[i]}
    </motion.p>
  );
}

type Fade = { opacity: MotionValue<number>; y: MotionValue<number> };

/** The closing sentence, beside the portrait once it has settled. */
function Closing({ fade, className, textClass, style }: { fade: Fade; className: string; textClass: string; style?: CSSProperties }) {
  return (
    <div className={`pointer-events-none ${className}`} style={style}>
      <motion.p className={textClass} style={fade}>
        I Design products and brands that feel clear, human, and <span className="font-bold">hard to forget.</span>
      </motion.p>
    </div>
  );
}

function useClosingIn(p: P): Fade {
  return { opacity: useGlide(p, WHO.closeText, [0, 1]), y: useGlide(p, WHO.closeText, [28, 0]) };
}

/*
 * The closing frame is also the first frame of "The stuff I'm good at", which
 * draws an exact copy of it (portrait, sentence, dark page) and takes it from
 * there. These are the pieces both use, so the two can never drift apart.
 */

/** Closing sentence on the 1920×1080 stage (place inside a StageCanvas). */
export function DeskClosing({ fade }: { fade: Fade }) {
  return (
    <Closing
      fade={fade}
      className="absolute inset-0 flex items-center"
      textClass="ml-[1046px] max-w-[500px] font-['Satoshi',sans-serif] text-[48px] leading-[1.2] text-[#fffff9] text-pretty"
    />
  );
}

/** Closing sentence in the compact layouts: under the portrait, or beside it on landscape. */
export function CompactClosing({ fade }: { fade: Fade }) {
  const { w: vw, h: vh } = useViewport();
  const geo = compactGeom(vw, vh);
  const pad = "px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))]";
  return (
    <Closing
      fade={fade}
      style={compactTextCol(geo, vw)}
      className={`absolute top-0 z-40 flex h-[100svh] flex-col text-[#fffff9] ${geo.land ? "justify-center pr-[max(5vw,env(safe-area-inset-right))]" : `justify-end pb-[calc(9svh+env(safe-area-inset-bottom))] ${pad}`}`}
      textClass="max-w-[26ch] font-['Satoshi',sans-serif] text-[clamp(21px,min(6vw,3.4svh),38px)] leading-[1.2] tracking-tight text-pretty"
    />
  );
}

/* ───────────────────────── Desktop: 1920×1080 stage ───────────────────────── */

const PH = 1080; // panel = one stage-height tall ≈ the photo's native size
const PW = PH * RATIO;
export const DESK: Box[] = [
  { x: (1920 - 342) / 2, y: 1080, w: 342 }, // below the stage
  { x: (1920 - 342) / 2, y: 528, w: 342 }, // card under the title
  { x: (1920 - 508) / 2, y: (1080 - 508 / RATIO) / 2, w: 508 }, // grown, centred
  { x: 180, y: 0, w: PW }, // panel, left
  { x: 180 - (PW * 0.05) / 2, y: -(PH * 0.05) / 2, w: PW * 1.05 }, // slow push-in
  // closing: portrait (576) + gap (96) + sentence (500) as one group, centred on the stage
  { x: (1920 - (576 + 96 + 500)) / 2, y: (1080 - 576 / RATIO) / 2, w: 576 },
];

/** The stage is centred and letterboxed, so the grown card sits at the viewport's centre. */
function deskCover(vw: number, vh: number) {
  const k = Math.min(vw / STAGE_W, vh / STAGE_H);
  const g = DESK[2];
  return coverScale(vw / 2, vh / 2, g.w * k, (g.w / RATIO) * k, vw, vh);
}

function WhoStage({ p }: { p: P }) {
  const box = usePortraitBox(p, () => DESK, () => PW);
  const promote = usePromote(p, 0.02, 1);

  const titleY = useGlide(p, RISE, [462, 262]);
  // the two words leave past the screen edges, not just the stage's: on a screen wider than 16:9
  // (ultrawide) the stage has room either side, and a fixed distance left them parked in view there
  const side = (vw: number, vh: number) => Math.max(0, (vw / Math.min(vw / STAGE_W, vh / STAGE_H) - STAGE_W) / 2);
  const whoX = useKeyed(p, OPEN, (vw, vh) => [611.98, -560 - side(vw, vh)], easeSoft);
  const iamX = useKeyed(p, OPEN, (vw, vh) => [940.12, 2100 + side(vw, vh)], easeSoft);
  const portraitOpacity = useScrub(p, FADE_IN, [0, 1]);

  const g = DESK[2];
  const bleed = useKeyed(p, BLEED, (vw, vh) => [1, deskCover(vw, vh)], easeSoft);
  const bleedOn = useTransform(p, (v) => (v >= BLEED[0] ? 1 : 0));
  const bleedPromote = usePromote(p, BLEED[0] - 0.03, BLEED[1] + 0.01);
  const closing = useClosingIn(p);

  const title =
    "absolute left-0 top-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[142.01px] font-black capitalize leading-[1.1] tracking-[-0.02em]";

  return (
    <StageCanvas>
      {/* darkness grows out from behind the grown card */}
      <motion.div
        aria-hidden
        className="absolute"
        style={{ left: g.x, top: g.y, width: g.w, height: g.w / RATIO, background: INK, scale: bleed, opacity: bleedOn, willChange: bleedPromote }}
      />

      <motion.div className={`${title} text-[#2c2c2c]`} style={{ x: whoX, y: titleY }}>
        Who
      </motion.div>
      <motion.div className={`${title} text-[#aeaeae]`} style={{ x: iamX, y: titleY }}>
        I AM?
      </motion.div>

      <motion.div
        className="absolute left-0 top-0 overflow-hidden"
        style={{ width: PW, height: PH, ...box, opacity: portraitOpacity, transformOrigin: "0 0", willChange: promote }}
      >
        <Portrait />
      </motion.div>

      <div className="absolute left-[1100px] top-1/2 grid w-[700px] -translate-y-1/2">
        {PARAS.map((_, i) => (
          <Para key={i} p={p} i={i} className="font-['Satoshi',sans-serif] text-[40px] leading-[56px] tracking-tight text-[#fffff9]" />
        ))}
      </div>

      <DeskClosing fade={closing} />
    </StageCanvas>
  );
}

/* ───────────────────────── Compact: phones, portrait tablets, short landscape ───────────────────────── */

/** All compact geometry from the viewport; landscape phones get a side-by-side layout. */
export function compactGeom(vw: number, vh: number) {
  const land = vw / vh >= 1;
  const smW = Math.min(vw * 0.56, vh * (land ? 0.3 : 0.4) * RATIO);
  const mdW = Math.min(vw * 0.8, vh * 0.6 * RATIO);
  // panel: as big as the photo can honestly be, never wider than the screen
  const panelH = land ? vh : Math.min(vw / RATIO, vh * 0.66);
  const panelW = panelH * RATIO;
  const panel: Box = land ? { x: vw * 0.06, y: 0, w: panelW } : { x: (vw - panelW) / 2, y: 0, w: panelW };
  const finW = land ? Math.min(vh * 0.62 * RATIO, vw * 0.3) : Math.min(vw * 0.6, vh * 0.44 * RATIO);
  const fin: Box = land
    ? { x: vw * 0.08, y: (vh - finW / RATIO) / 2, w: finW }
    : { x: (vw - finW) / 2, y: Math.max(72, vh * 0.1), w: finW };
  const boxes: Box[] = [
    { x: (vw - smW) / 2, y: vh, w: smW },
    { x: (vw - smW) / 2, y: vh * (land ? 0.78 : 0.66) - smW / RATIO / 2, w: smW },
    { x: (vw - mdW) / 2, y: vh * 0.52 - mdW / RATIO / 2, w: mdW },
    panel,
    { x: panel.x - (panel.w * 0.05) / 2, y: -(panelH * 0.05) / 2, w: panel.w * 1.05 },
    fin,
  ];
  return { land, boxes, panelW, panelH };
}

/** The text column: the full width on portrait screens, right of the panel on landscape. */
function compactTextCol(geo: ReturnType<typeof compactGeom>, vw: number) {
  return geo.land ? { left: geo.boxes[3].x + geo.panelW + vw * 0.05, right: 0 } : { left: 0, right: 0 };
}

function compactCover(vw: number, vh: number) {
  const m = compactGeom(vw, vh).boxes[2];
  const h = m.w / RATIO;
  return coverScale(m.x + m.w / 2, m.y + h / 2, m.w, h, vw, vh);
}

function WhoCompact({ p }: { p: P }) {
  const { w: vw, h: vh } = useViewport();
  const geo = compactGeom(vw, vh);
  const box = usePortraitBox(
    p,
    (w, h) => compactGeom(w, h).boxes,
    (w, h) => compactGeom(w, h).panelW
  );
  const promote = usePromote(p, 0.02, 1);

  // Title: stacked, centred, rises as the portrait arrives, then splits out sideways
  // lifts far enough to clear the card, never into the nav row on short screens
  const titleY = useGlide(p, RISE, ["0svh", geo.land ? "-10svh" : "-22svh"]);
  const whoX = useGlide(p, OPEN, ["0vw", "-120vw"]);
  const iamX = useGlide(p, OPEN, ["0vw", "120vw"]);
  const portraitOpacity = useScrub(p, FADE_IN, [0, 1]);

  const md = geo.boxes[2];
  const bleed = useKeyed(p, BLEED, (w, h) => [1, compactCover(w, h)], easeSoft);
  const bleedOn = useTransform(p, (v) => (v >= BLEED[0] ? 1 : 0));
  const bleedPromote = usePromote(p, BLEED[0] - 0.03, BLEED[1] + 0.01);
  const closing = useClosingIn(p);

  const pad = "px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))]";
  const textCol = compactTextCol(geo, vw);

  return (
    <>
      <motion.div
        aria-hidden
        className="absolute"
        style={{ left: md.x, top: md.y, width: md.w, height: md.w / RATIO, background: INK, scale: bleed, opacity: bleedOn, willChange: bleedPromote }}
      />

      <motion.div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-[100svh] flex-col items-center justify-center font-['Satoshi',sans-serif] text-[clamp(56px,min(27vw,16svh),200px)] font-black capitalize leading-[1.02] tracking-[-0.03em]"
        style={{ y: titleY }}
      >
        <motion.span className="block text-[#2c2c2c]" style={{ x: whoX }}>
          Who
        </motion.span>
        <motion.span className="block text-[#aeaeae]" style={{ x: iamX }}>
          I AM?
        </motion.span>
      </motion.div>

      <motion.div
        className="absolute left-0 top-0 z-10 overflow-hidden"
        style={{ width: geo.panelW, height: geo.panelH, ...box, opacity: portraitOpacity, transformOrigin: "0 0", willChange: promote }}
      >
        <Portrait />
      </motion.div>

      {/* paragraphs: under the photo on portrait screens, beside it on landscape */}
      <div
        className={`pointer-events-none absolute top-0 z-30 flex h-[100svh] flex-col ${geo.land ? "justify-center pr-[max(5vw,env(safe-area-inset-right))]" : `justify-end pb-[calc(10svh+env(safe-area-inset-bottom))] ${pad}`}`}
        style={textCol}
      >
        <div className="mx-auto grid w-full max-w-[640px]">
          {PARAS.map((_, i) => (
            <Para
              key={i}
              p={p}
              i={i}
              className="font-['Satoshi',sans-serif] text-[clamp(18px,min(5.4vw,3.1svh),32px)] leading-[1.3] tracking-tight text-[#fffff9] text-pretty"
            />
          ))}
        </div>
      </div>

      <CompactClosing fade={closing} />
    </>
  );
}

/**
 * Who I am, driven by its own progress (0 → 1 ends on the closing frame).
 * It has no section of its own: it shares one pinned stage with "The stuff
 * I'm good at" (see AboutSequence).
 */
export function WhoScene({ p, compact }: { p: P; compact: boolean }) {
  return compact ? <WhoCompact p={p} /> : <WhoStage p={p} />;
}
