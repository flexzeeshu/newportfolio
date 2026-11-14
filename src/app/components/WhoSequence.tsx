import { motion, useTransform, type MotionValue } from "motion/react";
import type { CSSProperties } from "react";
import { useViewport, useIsCompact, type SectionTimeline } from "../../lib/hooks";
import { useKeyed, useScrub, usePromote } from "../../lib/motion";
import { Section, StageCanvas } from "./Stage";
import imgPortrait from "/frame76.webp";

/* ════════════════════════════════════════════════════════════════════
 * WHO I AM
 *
 * The portrait is only 748×1024, so it is never blown up to full bleed.
 * Instead the page goes dark *out of the photo*: its backdrop is near-black
 * (#070707), so a #070707 field that grows from behind the card reads as
 * the picture's own darkness flooding the page. The photo itself tops out
 * at roughly its native resolution (one stage-height tall), then drifts.
 *
 *   0.00  title                         0.43  four paragraphs, one at a time,
 *   0.05  portrait rises                      never overlapping (in · hold · out)
 *   0.20  title splits, portrait grows  0.87  closing frame, settled by 0.95
 *   0.30  darkness spreads from it      1.00  "The stuff I'm good at" slides over
 *
 * Every value is a transform or an opacity.
 * ════════════════════════════════════════════════════════════════════ */

const RATIO = 748 / 1024; // portrait w/h
const INK = "#070707"; // the photo's own backdrop

const PARAS = [
  "I'm Muhammad Usama a Google-Certified UX Designer with 4+ years of experience designing products, brands, and digital experiences that feel clear, useful, and actually human.",
  "Making complicated things feel ridiculously simple through thoughtful UX, product strategy, and visual systems built to reduce friction and create real impact.",
  "Blending UX, product thinking, visual identity, and growth-focused design into experiences people instantly understand and actually remember.",
  "Good design isn't decoration — it's direction, shaping how people feel, interact, trust, and connect with a product from the very first click.",
];

// portrait box keyframes (shared by both layouts)
const BOX_KEYS = [0, 0.05, 0.15, 0.2, 0.3, 0.31, 0.42, 0.86, 0.95];
// box index per key: 0 below · 1 card · 2 grown · 3 panel · 4 drift · 5 closing
const BOX_AT = [0, 0, 1, 1, 2, 2, 3, 4, 5];
const BLEED: [number, number] = [0.3, 0.4];

type P = MotionValue<number>;
type Box = { x: number; y: number; w: number };

/** Moves a `baseW`-wide portrait through `boxes` with translate + scale (origin top-left). */
function usePortraitBox(p: P, boxes: (vw: number, vh: number) => Box[], baseW: (vw: number, vh: number) => number) {
  const pick = (f: (b: Box, vw: number, vh: number) => number) => (vw: number, vh: number) => {
    const b = boxes(vw, vh);
    return BOX_AT.map((i) => f(b[i], vw, vh));
  };
  const x = useKeyed(p, BOX_KEYS, pick((b) => b.x));
  const y = useKeyed(p, BOX_KEYS, pick((b) => b.y));
  const scale = useKeyed(p, BOX_KEYS, pick((b, vw, vh) => b.w / baseW(vw, vh)));
  return { x, y, scale };
}

function Para({ p, i, className }: { p: P; i: number; className: string }) {
  const s = 0.43 + i * 0.11;
  const keys = [s, s + 0.03, s + 0.08, s + 0.105];
  const opacity = useScrub(p, keys, [0, 1, 1, 0]);
  const y = useScrub(p, keys, [40, 0, 0, -40]);
  return (
    <motion.p className={`col-start-1 row-start-1 ${className}`} style={{ opacity, y }}>
      {PARAS[i]}
    </motion.p>
  );
}

function Closing({
  p,
  className,
  lineClass,
  subClass,
  style,
}: {
  p: P;
  className: string;
  lineClass: string;
  subClass: string;
  style?: CSSProperties;
}) {
  const o1 = useScrub(p, [0.89, 0.95], [0, 1]);
  const y1 = useScrub(p, [0.89, 0.95], [36, 0]);
  const o2 = useScrub(p, [0.91, 0.97], [0, 1]);
  const y2 = useScrub(p, [0.91, 0.97], [28, 0]);
  return (
    <div className={`pointer-events-none ${className}`} style={style}>
      <motion.div className={lineClass} style={{ opacity: o1, y: y1 }}>
        <div>
          Less <span className="text-white/30">noise.</span>
        </div>
        <div>
          More <span className="text-white/30">impact.</span>
        </div>
      </motion.div>
      <motion.p className={subClass} style={{ opacity: o2, y: y2 }}>
        I Design products and brands that feel clear, human, and <span className="font-bold">hard to forget.</span>
      </motion.p>
    </div>
  );
}

/* ───────────────────────── Desktop: 1920×1080 stage ───────────────────────── */

const PH = 1080; // panel = one stage-height tall ≈ the photo's native size
const PW = PH * RATIO;
const DESK: Box[] = [
  { x: (1920 - 342) / 2, y: 1080, w: 342 }, // below the stage
  { x: (1920 - 342) / 2, y: 528, w: 342 }, // card under the title
  { x: (1920 - 508) / 2, y: (1080 - 508 / RATIO) / 2, w: 508 }, // grown, centred
  { x: 180, y: 0, w: PW }, // panel, left
  { x: 180 - (PW * 0.05) / 2, y: -(PH * 0.05) / 2, w: PW * 1.05 }, // slow push-in
  { x: 792, y: 186, w: 576 }, // closing
];

function WhoStage({ p }: { p: P }) {
  const box = usePortraitBox(p, () => DESK, () => PW);
  const promote = usePromote(p, 0.02, 1);

  const titleY = useScrub(p, [0.05, 0.15], [462, 262]);
  const whoX = useScrub(p, [0.2, 0.3], [611.98, -560]);
  const iamX = useScrub(p, [0.2, 0.3], [940.12, 2100]);
  const portraitOpacity = useScrub(p, [0.05, 0.09], [0, 1]);

  const g = DESK[2];
  const bleed = useScrub(p, BLEED, [1, 9]);
  const bleedOn = useTransform(p, (v) => (v >= BLEED[0] ? 1 : 0));
  const bleedPromote = usePromote(p, BLEED[0] - 0.03, BLEED[1] + 0.01);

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
        <img src={imgPortrait} alt="Portrait of Muhammad Usama" width={748} height={1024} className="h-full w-full object-cover" draggable={false} decoding="async" />
      </motion.div>

      <div className="absolute left-[1100px] top-1/2 grid w-[700px] -translate-y-1/2">
        {PARAS.map((_, i) => (
          <Para key={i} p={p} i={i} className="font-['Satoshi',sans-serif] text-[40px] leading-[56px] tracking-tight text-[#fffff9]" />
        ))}
      </div>

      <Closing
        p={p}
        className="absolute inset-0"
        lineClass="absolute left-[60px] top-[368px] w-max font-['Satoshi',sans-serif] text-[104px] font-black capitalize leading-[1.1] tracking-[-2.08px] text-[#fffff9]"
        subClass="absolute left-[1400px] top-[218px] max-w-[460px] font-['Satoshi',sans-serif] text-[44px] leading-[1.2] text-[#fffff9] text-pretty"
      />
    </StageCanvas>
  );
}

/* ───────────────────────── Compact: phones, portrait tablets, short landscape ───────────────────────── */

/** All compact geometry from the viewport; landscape phones get a side-by-side layout. */
function compactGeom(vw: number, vh: number) {
  const land = vw / vh >= 1;
  const smW = Math.min(vw * 0.56, vh * (land ? 0.3 : 0.4) * RATIO);
  const mdW = Math.min(vw * 0.8, vh * 0.6 * RATIO);
  // panel: as big as the photo can honestly be, never wider than the screen
  const panelH = land ? vh : Math.min(vw / RATIO, vh * 0.66);
  const panelW = panelH * RATIO;
  const panel: Box = land ? { x: vw * 0.06, y: 0, w: panelW } : { x: (vw - panelW) / 2, y: 0, w: panelW };
  const finW = land ? Math.min(vh * 0.62 * RATIO, vw * 0.3) : Math.min(vw * 0.5, vh * 0.36 * RATIO);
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
  const titleY = useScrub(p, [0.05, 0.15], ["0svh", geo.land ? "-10svh" : "-22svh"]);
  const whoX = useScrub(p, [0.2, 0.3], ["0vw", "-120vw"]);
  const iamX = useScrub(p, [0.2, 0.3], ["0vw", "120vw"]);
  const portraitOpacity = useScrub(p, [0.05, 0.09], [0, 1]);

  const md = geo.boxes[2];
  const bleedTo = (2 * Math.hypot(vw, vh)) / Math.min(md.w, md.w / RATIO);
  const bleed = useScrub(p, BLEED, [1, bleedTo]);
  const bleedOn = useTransform(p, (v) => (v >= BLEED[0] ? 1 : 0));
  const bleedPromote = usePromote(p, BLEED[0] - 0.03, BLEED[1] + 0.01);

  const pad = "px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))]";
  const textCol = geo.land
    ? { left: geo.boxes[3].x + geo.panelW + vw * 0.05, right: 0 }
    : { left: 0, right: 0 };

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
        <img src={imgPortrait} alt="Portrait of Muhammad Usama" width={748} height={1024} className="h-full w-full object-cover" draggable={false} decoding="async" />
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

      <Closing
        p={p}
        style={textCol}
        className={`absolute top-0 z-40 flex h-[100svh] flex-col text-[#fffff9] ${geo.land ? "justify-center pr-[max(5vw,env(safe-area-inset-right))]" : `justify-end pb-[calc(9svh+env(safe-area-inset-bottom))] ${pad}`}`}
        lineClass="font-['Satoshi',sans-serif] text-[clamp(38px,min(11.5vw,7svh),96px)] font-black capitalize leading-[1.08] tracking-[-0.04em]"
        subClass="mt-4 max-w-[30ch] font-['Satoshi',sans-serif] text-[clamp(17px,min(4.4vw,2.8svh),28px)] leading-[1.25] tracking-tight text-pretty"
      />
    </>
  );
}

export function WhoSequence() {
  const compact = useIsCompact();
  return (
    <Section id="about" className="bg-[#f9f9f9]">
      {(t: SectionTimeline) => (
        <div className="absolute inset-0 bg-[#f9f9f9]">{compact ? <WhoCompact p={t.progress} /> : <WhoStage p={t.progress} />}</div>
      )}
    </Section>
  );
}
