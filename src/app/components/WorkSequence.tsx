import {
  animate,
  cubicBezier,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionStyle,
  type MotionValue,
} from "motion/react";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { useGlyphs } from "../../lib/glyphs";
import { useIsCompact, useStageScale, useViewport, type SectionTimeline } from "../../lib/hooks";
import { easeOut, easeSoft, lerpKeys, useGlide, useScene, usePromote } from "../../lib/motion";
import { WORK_MEDIA } from "../../lib/media";
import { scroller } from "../../lib/scroller";
import { SECTIONS, WORK, sectionY, setWorkPlay, workScrollV } from "../../lib/sections";
import { Curtain, Section, StageCanvas } from "./Stage";

/* ════════════════════════════════════════════════════════════════════
 * SELECTED WORK — "the plate"
 *
 * One large plate holds every project. Nothing slides past: the plate stays
 * put and its image changes through a shutter of vertical strips that rise in
 * a wave, while the project name rolls letter by letter.
 *
 * The name sits inside the plate, bottom-left over the image's shade, at one
 * size for every project (the size the longest name fits at), so it never
 * straddles the plate's edge and never changes size between projects.
 *
 * In scene units (see WORK in lib/sections.ts for how they map to the scroll):
 *
 *  -1 → 0  "Selected Work" rises out of a mask on the incoming page
 *   0      the pin starts the opening, a ~2 s timed play (not scrubbed):
 *  0.02    a black curtain rises, the heading inverts at its edge
 *  0.07    the heading travels up-left (blurred while it moves) and settles
 *          as the section label
 *  0.10    the first project wipes in; index, rail and progress line arrive
 *  0.30 …  one beat per further project, on the scroll: strips wipe up
 *          left → right, the old name rolls out, the new one rolls in, the
 *          counter turns, the progress line advances a quarter
 *  0.84    the last project holds until Contact slides over it
 *
 * Every move is a transform. A strip is the Curtain trick at small scale: a
 * window that translates up while its content is counter-translated, so the
 * image stands still and only the reveal edge travels.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const projects = [
  {
    number: "01",
    title: "Bytkey",
    tags: ["UX Design", "Finance Mobile App"],
    cta: "Notion Case Study",
    link: "https://www.notion.so/awesomaa1/Bytekey-Fintech-App-1f044606a6a9803c9ac2cd76d2deb34b",
  },
  {
    number: "02",
    title: "Voxworks",
    tags: ["UX Design", "Real Estate Ai Powered Calling Agent"],
    cta: "Notion Case Study",
    link: "https://app.notion.com/p/awesomaa1/Voxworks-AI-Calling-Dashboard-for-Real-Estate-21a44606a6a9809d9e44effb1b7c2488?pvs=23&assetsVersion=23.13.20260603.1354",
  },
  {
    number: "03",
    title: "Citea",
    tags: ["UX Design", "Small Business Management Dashboard"],
    cta: "Case Study",
    link: "https://awesomaa1.notion.site/Citea-Small-Business-Management-19544606a6a980068bf9f7d0ac60d7b6",
  },
  {
    number: "04",
    title: "Mineral Mama",
    tags: ["Brand Identity"],
    cta: "Behance",
    link: "https://www.behance.net/gallery/247909955/Mineral-Mama-Brand-Identity-Design",
  },
];
const COUNT = projects.length;
const LAST = COUNT - 1;

/* ── Timeline (scene units; everything up to WORK.intro plays on a clock) ── */
const CURTAIN: [number, number] = [0.02, 0.07];
const LABEL = [0.07, 0.135]; //  heading → section label
const CHROME = [0.12, 0.18]; //  index, rail and progress line arrive
const TS = [0.1, 0.3, 0.52, 0.74]; // project i starts arriving
const D = 0.1; //                one change, start to finish
const WIPE = 0.06; //            one strip of the shutter; the rest of D is the stagger

const INK = "#fffff9";
const DIM = "#6f6f6c";
const TRACK = -0.04; // title letter-spacing, em

const easeIn = cubicBezier(0.5, 0, 0.9, 0.5);

/** The project whose case study the plate opens: it changes hands mid-wipe. */
function activeAt(v: number) {
  let a = 0;
  for (let i = 1; i < COUNT; i++) if (v >= TS[i] + D / 2) a = i;
  return a;
}
function useActive(s: P) {
  const [active, setActive] = useState(() => activeAt(s.get()));
  const seen = useRef(active);
  useMotionValueEvent(s, "change", (v) => {
    const next = activeAt(v);
    if (next === seen.current) return;
    seen.current = next;
    // `s` can change while a parent is rendering (a derived motion value re-reads on render): never set state from inside that
    queueMicrotask(() => setActive(next));
  });
  return active;
}

const jumpTo = (i: number) => scroller.scrollTo(sectionY("work", SECTIONS.work.snaps[i]), { duration: 1100 });

/** Blur on the heading while it travels into the label (the Expertise headline does the same): none at rest. */
function useTravelBlur(s: P, peak: number) {
  return useTransform(s, (v) => {
    const k = easeSoft(Math.min(1, Math.max(0, (v - LABEL[0]) / (LABEL[1] - LABEL[0]))));
    const b = peak * Math.sin(Math.PI * k);
    return b < 0.05 ? "none" : `blur(${b.toFixed(2)}px)`;
  });
}

/** Keyframes whose px values come from the current layout: read live, never stale after a resize. */
function useKeys(s: P, keys: number[], vals: number[]) {
  const ref = useRef(vals);
  ref.current = vals;
  return useTransform(s, (v) => lerpKeys(v, keys, ref.current, easeSoft));
}

/* ───────────────────────── Type ───────────────────────── */

/*
 * Letters are separate boxes so each can roll on its own, which drops the
 * font's kerning (at 224px, "Vo" opens up by 20px). `useGlyphs` (lib/glyphs)
 * measures the pairs and gives them back as margins, so the split word sets
 * exactly like the unsplit one; its `width` is used to fit titles on phones.
 */

/** One letter of project i's name: rolls in from below, rolls out above when the next project arrives. */
function Letter({ s, i, j, n, kern, children }: { s: P; i: number; j: number; n: number; kern: number; children: string }) {
  const gaps = Math.max(1, n - 1);
  const a = TS[i] + D * 0.42 + j * Math.min(0.004, (D * 0.3) / gaps);
  const o = i < LAST ? TS[i + 1] + j * Math.min(0.003, (D * 0.2) / gaps) : 0;
  const y = useTransform(
    s,
    i < LAST ? [a, a + D * 0.5, o, o + D * 0.4] : [a, a + D * 0.5],
    i < LAST ? ["86%", "0%", "0%", "-86%"] : ["86%", "0%"],
    { ease: i < LAST ? [easeOut, easeSoft, easeIn] : [easeOut] }
  );
  return (
    <motion.span className="inline-block" style={{ y, marginLeft: kern ? `${kern}em` : undefined }}>
      {children}
    </motion.span>
  );
}

/**
 * Project i's name in a one-line mask, anchored to the bottom-left of its
 * parent. The mask is 1.06em tall: just the ascender-to-descender band, so a
 * letter is gone the moment it leaves the line.
 */
function TitleLine({ s, i, color, size }: { s: P; i: number; color: string; size: number }) {
  const text = projects[i].title;
  const { kern } = useGlyphs(text, TRACK);
  const chars = [...text];
  const end = i < LAST ? TS[i + 1] + D * 0.65 : TS[i] + D * 1.3;
  const promote = usePromote(s, TS[i] + D * 0.3, end);
  return (
    <motion.div
      aria-hidden
      className="absolute bottom-0 left-0 overflow-hidden whitespace-nowrap pr-[0.12em] font-['Satoshi',sans-serif] font-black"
      style={{ fontSize: size, height: "1.06em", letterSpacing: `${TRACK}em`, color, willChange: promote }}
    >
      <div style={{ lineHeight: 1.3, marginTop: "-0.25em" }}>
        {chars.map((ch, j) => (
          <Letter key={j} s={s} i={i} j={j} n={chars.length} kern={kern[j] ?? 0}>
            {ch === " " ? " " : ch}
          </Letter>
        ))}
      </div>
    </motion.div>
  );
}

/**
 * One type size for every project name: the size at which the longest name
 * fills `room` px, but never over `max`. (Sized per name, a short name was set
 * far larger than a long one and the plate's type jumped between projects.)
 */
function useTitleSize(room: number, max: number) {
  // fixed-length list: one measurement per project
  const widths = projects.map((pr) => useGlyphs(pr.title, TRACK).width); // eslint-disable-line react-hooks/rules-of-hooks
  return Math.floor(Math.min(max, room / Math.max(...widths)));
}

/** A word that rises out of a mask (the heading's entrance during the seam). */
function Rise({ s, range, color, children }: { s: P; range: number[]; color: string; children: string }) {
  const y = useTransform(s, range, ["104%", "0%"], { ease: easeOut });
  return (
    <span className="-mr-[0.06em] block overflow-hidden pr-[0.06em]">
      <motion.span className="block" style={{ y, color }}>
        {children}
      </motion.span>
    </span>
  );
}

function Arrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path d="M7 17L17 7M17 7H8.5M17 7V15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

/* ───────────────────────── The plate ───────────────────────── */

/** Strip k of project i: a window that rises while its content is counter-translated. */
function Shutter({ s, i, k, n, children }: { s: P; i: number; k: number; n: number; children: ReactNode }) {
  const a = TS[i] + (k * (D - WIPE)) / Math.max(1, n - 1);
  const range = [a, a + WIPE];
  const y = useTransform(s, range, ["100%", "0%"], { ease: easeSoft });
  const counter = useTransform(s, range, ["-100%", "0%"], { ease: easeSoft });
  const promote = usePromote(s, a - 0.02, a + WIPE + 0.01);
  return (
    <motion.div className="absolute inset-0 overflow-hidden" style={{ y, willChange: promote }}>
      <motion.div className="absolute inset-0" style={{ y: counter, willChange: promote }}>
        {children}
      </motion.div>
    </motion.div>
  );
}

/**
 * What project i's image does, shared by all of its strips so the picture
 * stays whole: it settles back from a push-in as it is revealed, then drifts
 * up and grows a touch while the next one covers it (the growth exactly
 * cancels the drift at the bottom edge, so no gap opens under it).
 */
function useCover(s: P, i: number) {
  const settle = [TS[i], TS[i] + D + 0.03];
  const next = i < LAST ? [TS[i + 1], TS[i + 1] + D] : [2, 3];
  const scale = useTransform(s, [...settle, ...next], [1.16, 1, 1, 1.06], { ease: [easeOut, easeSoft, easeSoft] });
  const y = useTransform(s, next, ["0%", "-3%"], { ease: easeSoft });
  const willChange = useTransform(s, (v) =>
    (v >= settle[0] - 0.02 && v <= settle[1] + 0.01) || (v >= next[0] - 0.02 && v <= next[1] + 0.01) ? "transform" : "auto"
  );
  return { scale, y, willChange };
}

/**
 * "View project" pill that trails the pointer over the plate (mouse only). It
 * grows in from 60% as it fades in (never from a dot), follows closely enough
 * to feel attached, and dips slightly while the button is held.
 */
function useCursor() {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const on = useMotionValue(0);
  const down = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 560, damping: 42, mass: 0.45 });
  const sy = useSpring(y, { stiffness: 560, damping: 42, mass: 0.45 });
  const shown = useSpring(on, { stiffness: 380, damping: 32, mass: 0.6 });
  const pressed = useSpring(down, { stiffness: 700, damping: 40 });
  const scale = useTransform([shown, pressed], ([s, d]: number[]) => (0.6 + 0.4 * s) * (1 - 0.08 * d));
  const opacity = useTransform(shown, (s) => Math.min(1, Math.max(0, s)));
  // the plate may sit inside a scaled stage: convert to its own px
  const at = (e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const k = el.offsetWidth / (r.width || 1);
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
  };
  return {
    style: { x: sx, y: sy, scale, opacity } as MotionStyle,
    handlers: {
      onPointerDown(e: PointerEvent<HTMLElement>) {
        if (e.pointerType === "mouse") down.set(1);
      },
      onPointerUp() {
        down.set(0);
      },
      onPointerEnter(e: PointerEvent<HTMLElement>) {
        if (e.pointerType !== "mouse") return;
        const [px, py] = at(e);
        x.jump(px);
        y.jump(py);
        sx.jump(px);
        sy.jump(py);
        on.set(1);
      },
      onPointerMove(e: PointerEvent<HTMLElement>) {
        if (e.pointerType !== "mouse") return;
        const [px, py] = at(e);
        x.set(px);
        y.set(py);
        on.set(1);
      },
      onPointerLeave() {
        on.set(0);
        down.set(0);
      },
    },
  };
}

function Plate({
  s,
  strips,
  overlap,
  sizes,
  active,
  cursor,
  className = "",
  style,
  children,
}: {
  s: P;
  strips: number;
  /** px each strip runs under its neighbour: at least two device px, or the antialiased seam shows what is behind */
  overlap: number;
  sizes: string;
  active: number;
  /** show the trailing "View" disc (layouts that are driven by a mouse) */
  cursor?: boolean;
  className?: string;
  style: CSSProperties;
  children?: ReactNode;
}) {
  // fixed-length list: one set of image moves per project
  const covers = projects.map((_, i) => useCover(s, i)); // eslint-disable-line react-hooks/rules-of-hooks
  const disc = useCursor();
  const shade = useTransform(s, [TS[0], TS[0] + D * 0.6], [0, 1]);
  // nothing to open until the first image is up (the plate is an empty rectangle over the heading before that)
  const pointerEvents = useTransform(s, (v) => (v >= TS[0] + D * 0.5 ? "auto" : "none"));

  return (
    // the rail carries the real, labelled link; this is the big pointer target for the same destination
    <motion.a
      href={projects[active].link}
      target="_blank"
      rel="noopener noreferrer"
      tabIndex={-1}
      aria-hidden
      draggable={false}
      className={`group absolute block overflow-hidden text-[#fffff9] ${cursor ? "[@media(hover:hover)_and_(pointer:fine)]:cursor-none" : ""} ${className}`}
      style={{ ...style, pointerEvents }}
      {...(cursor ? disc.handlers : {})}
    >
      {/* hover: a slow, small push-in of the whole picture */}
      <div className="absolute inset-0 transition-transform duration-[1100ms] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.03]">
        {/*
          Painted project by project, each as its own row of strips. (Strip by strip, every
          antialiased strip edge blended a little of the covered projects back in: a hairline
          at each seam.) Strips also run a little under their neighbour, so an edge only ever
          blends with more of the same picture.
        */}
        {projects.map((pr, i) => (
          <div key={pr.number} className="absolute inset-0">
            {Array.from({ length: strips }, (_, k) => (
              <div key={k} className="absolute inset-y-0 overflow-hidden" style={{ left: `${(k * 100) / strips}%`, width: `calc(${100 / strips}% + ${overlap}px)` }}>
                <Shutter s={s} i={i} k={k} n={strips}>
                  <motion.img
                    src={WORK_MEDIA[i].src}
                    srcSet={WORK_MEDIA[i].srcSet}
                    sizes={sizes}
                    alt=""
                    className="absolute top-0 h-full max-w-none object-cover"
                    style={{ left: `calc(${-k} * (100% - ${overlap}px))`, width: `calc(${strips} * (100% - ${overlap}px))`, ...covers[i] }}
                    decoding="async"
                    draggable={false}
                    {...({ fetchpriority: "low" } as Record<string, string>)}
                  />
                </Shutter>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* keeps the white name readable on light covers; arrives with the first image (the page is still light before it) */}
      <motion.div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(3,3,1,0.72)_0%,rgba(3,3,1,0.34)_24%,rgba(3,3,1,0)_52%)]"
        style={{ opacity: shade }}
      />

      {children}

      {cursor && (
        // centred on the pointer with `translate` (Motion owns `transform` for x / y / scale)
        <motion.div
          className="pointer-events-none absolute left-0 top-0 z-10 flex h-[60px] -translate-x-1/2 -translate-y-1/2 items-center gap-[10px] whitespace-nowrap rounded-full bg-[#fffff9] pl-[26px] pr-[22px] font-['Satoshi',sans-serif] text-[20px] font-bold tracking-[-0.01em] text-[#030301] shadow-[0_12px_32px_rgba(3,3,1,0.28)]"
          style={disc.style}
        >
          View project
          <Arrow className="h-[20px] w-[20px]" />
        </motion.div>
      )}
    </motion.a>
  );
}

/* ───────────────────────── Rail pieces (both layouts) ───────────────────────── */

/** Index, rail and progress line arrive together, a beat apart. */
function useChrome(s: P, k = 0) {
  const keys = [CHROME[0] + k * 0.012, CHROME[1] + k * 0.012];
  const opacity = useGlide(s, keys, [0, 1]);
  const y = useGlide(s, keys, [26, 0]);
  // not clickable while invisible
  const pointerEvents = useTransform(opacity, (v) => (v > 0.6 ? "auto" : "none"));
  return { opacity, y, pointerEvents };
}

/** Line i of a stack that swaps with the project: rolls in from below, out above. */
function Swap({ s, i, className = "", children }: { s: P; i: number; className?: string; children: ReactNode }) {
  const a = TS[i] + D * 0.45;
  const o = i < LAST ? TS[i + 1] + D * 0.08 : 0;
  const y = useTransform(
    s,
    i < LAST ? [a, a + D * 0.45, o, o + D * 0.4] : [a, a + D * 0.45],
    i < LAST ? ["104%", "0%", "0%", "-104%"] : ["104%", "0%"],
    { ease: i < LAST ? [easeOut, easeSoft, easeIn] : [easeOut] }
  );
  // a grid item stretches to the tallest line in the stack, so 104% always clears the mask
  return (
    <motion.span className={`col-start-1 row-start-1 block ${className}`} style={{ y }}>
      {children}
    </motion.span>
  );
}

function Tags({ s, className = "" }: { s: P; className?: string }) {
  return (
    <span className={`grid overflow-hidden ${className}`}>
      {projects.map((pr, i) => (
        <Swap key={pr.number} s={s} i={i}>
          {pr.tags.map((tag, k) => (
            <span key={tag}>
              {k > 0 && <span className="mx-[0.6em] text-[#6f6f6c]">/</span>}
              {tag}
            </span>
          ))}
        </Swap>
      ))}
    </span>
  );
}

/** The labelled link to the active case study. */
function CaseLink({ s, active, align = "end", className = "" }: { s: P; active: number; align?: "start" | "end"; className?: string }) {
  const pr = projects[active];
  return (
    <a
      href={pr.link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${pr.title}: ${pr.cta} (opens in a new tab)`}
      className={`draw-line group flex items-center gap-[0.45em] whitespace-nowrap ${className}`}
    >
      {/*
        Labels differ in length. Set against the right edge they line up on a shared arrow;
        set against the left, each carries its own so the arrow always follows the words.
      */}
      <span aria-hidden className={`grid overflow-hidden ${align === "end" ? "justify-items-end" : "justify-items-start"}`}>
        {projects.map((p, i) => (
          <Swap key={p.number} s={s} i={i} className={align === "start" ? "!flex items-center gap-[0.45em]" : ""}>
            {p.cta}
            {align === "start" && <Arrow className="h-[1.05em] w-[1.05em]" />}
          </Swap>
        ))}
      </span>
      {align === "end" && (
        <Arrow className="h-[1.05em] w-[1.05em] transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-[2px] group-hover:translate-x-[2px]" />
      )}
    </a>
  );
}

/** "01 / 04": the unit digit turns like an odometer. */
function Counter({ s, className = "" }: { s: P; className?: string }) {
  const keys = TS.slice(1).flatMap((t) => [t + D * 0.2, t + D * 0.8]);
  const vals = TS.slice(1).flatMap((_, k) => [`${(-k * 100) / COUNT}%`, `${(-(k + 1) * 100) / COUNT}%`]);
  const y = useGlide(s, keys, vals);
  return (
    <div aria-hidden className={`flex items-start whitespace-nowrap leading-[1.2] ${className}`}>
      <span className="flex h-[1.2em] items-start overflow-hidden">
        <span>0</span>
        <motion.span className="flex flex-col" style={{ y }}>
          {projects.map((pr, i) => (
            <span key={pr.number} className="block h-[1.2em]">
              {i + 1}
            </span>
          ))}
        </motion.span>
      </span>
      <span className="ml-[0.55em] text-[#6f6f6c]">/ 0{COUNT}</span>
    </div>
  );
}

/** Progress line: draws in with the chrome, then fills a quarter per project. */
function Progress({ s, thickness, className = "", style }: { s: P; thickness: number; className?: string; style?: CSSProperties }) {
  const track = useGlide(s, [CHROME[0], CHROME[1] + 0.02], [0, 1]);
  const fill = useGlide(
    s,
    TS.flatMap((t) => [t, t + D]),
    TS.flatMap((_, i) => [i / COUNT, (i + 1) / COUNT])
  );
  return (
    <div aria-hidden className={className} style={{ height: thickness, ...style }}>
      <motion.div className="absolute inset-0 origin-left bg-[#fffff9]/[0.16]" style={{ scaleX: track }} />
      <motion.div className="absolute inset-0 origin-left bg-[#fffff9]" style={{ scaleX: fill }} />
    </div>
  );
}

/* ───────────────────────── Desktop stage (1920×1080) ───────────────────────── */

const M = 96; // page margin
const PLATE = { x: 448, y: 160, w: 1376, h: 764 };
const TITLE_INSET = 56; // the name's distance from the plate's left and bottom edges
const TITLE_MAX = 168; // never larger than this, however short the names
const TITLE_ROOM = PLATE.w * 0.66; // the longest name fills about two thirds of the plate
const HEAD_SIZE = 132;
const LABEL_SIZE = 40;
const RAIL_Y = 966;

/** Stage px for small text: the design size, but never under `min` CSS px once the stage is scaled down. */
const legible = (design: number, min: number, scale: number) => Math.max(design, min / scale);

function DeskHeading({ s, strong, weak, count }: { s: P; strong: string; weak: string; count?: boolean }) {
  // centred → left-aligned at the margin without measuring: the anchor travels to the margin
  // while the heading's own -50% shift is let go
  const x = useGlide(s, LABEL, [960, M]);
  const y = useGlide(s, LABEL, [486, PLATE.y - LABEL_SIZE * 0.2]);
  const shift = useGlide(s, LABEL, ["-50%", "0%"]);
  const scale = useGlide(s, LABEL, [1, LABEL_SIZE / HEAD_SIZE]);
  const countOpacity = useGlide(s, [LABEL[1] - 0.02, LABEL[1] + 0.03], [0, 1]);
  const promote = usePromote(s, LABEL[0] - 0.03, LABEL[1] + 0.01);
  const filter = useTravelBlur(s, 5);
  return (
    <StageCanvas>
      <motion.div className="absolute left-0 top-0" style={{ x, y, willChange: promote }}>
        <motion.div
          className="relative flex gap-[46px] whitespace-nowrap font-['Satoshi',sans-serif] font-black capitalize leading-[1.1] tracking-[-0.02em]"
          style={{ fontSize: HEAD_SIZE, x: shift, scale, filter, transformOrigin: "0 0" }}
        >
          <Rise s={s} range={[-0.56, -0.12]} color={strong}>
            Selected
          </Rise>
          <Rise s={s} range={[-0.46, -0.02]} color={weak}>
            Work
          </Rise>
          {count && (
            <motion.span
              className="absolute left-full top-[0.16em] ml-[0.2em] text-[0.4em] font-medium leading-none tracking-normal"
              style={{ opacity: countOpacity, color: weak }}
            >
              (0{COUNT})
            </motion.span>
          )}
        </motion.div>
      </motion.div>
    </StageCanvas>
  );
}

function IndexRow({ s, i, scale }: { s: P; i: number; scale: number }) {
  const keys = i < LAST ? [TS[i], TS[i] + D, TS[i + 1], TS[i + 1] + D] : [TS[i], TS[i] + D];
  const on = i < LAST ? [0, 1, 1, 0] : [0, 1];
  const opacity = useGlide(s, keys, on.map((v) => 0.38 + 0.62 * v));
  const x = useGlide(s, keys, on.map((v) => v * 42));
  const mark = useGlide(s, keys, on);
  const pr = projects[i];
  return (
    <li>
      <button type="button" onClick={() => jumpTo(i)} className="relative flex items-baseline py-[9px] text-left text-[#fffff9]">
        {/* the active row steps right to make room for its mark */}
        <motion.span aria-hidden className="absolute left-0 top-1/2 h-[1.5px] w-[28px] origin-left bg-current" style={{ scaleX: mark }} />
        <motion.span className="flex items-baseline gap-[16px]" style={{ opacity, x }}>
          <span className="font-medium tabular-nums text-[#6f6f6c]" style={{ fontSize: legible(14, 10, scale) }}>
            {pr.number}
          </span>
          <span className="draw-line font-medium leading-[1.2] tracking-[-0.01em]" style={{ fontSize: legible(24, 13, scale) }}>
            {pr.title}
          </span>
        </motion.span>
      </button>
    </li>
  );
}

function WorkStage({ s }: { s: P }) {
  const scale = useStageScale();
  const active = useActive(s);
  const index = useChrome(s, 0);
  const rail = useChrome(s, 1);
  const titleSize = useTitleSize(TITLE_ROOM, TITLE_MAX);

  return (
    <>
      <DeskHeading s={s} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={s} range={CURTAIN} color="#030301" ease={easeSoft}>
        <DeskHeading s={s} strong={INK} weak={DIM} count />
      </Curtain>

      <StageCanvas>
        <motion.nav aria-label="Projects" className="absolute font-['Satoshi',sans-serif]" style={{ left: M, top: 268, ...index }}>
          <ol>
            {projects.map((pr, i) => (
              <IndexRow key={pr.number} s={s} i={i} scale={scale} />
            ))}
          </ol>
        </motion.nav>

        <Plate
          s={s}
          strips={6}
          overlap={Math.ceil(2 / scale)}
          active={active}
          cursor
          sizes={`${Math.round(PLATE.w * scale)}px`}
          style={{ left: PLATE.x, top: PLATE.y, width: PLATE.w, height: PLATE.h }}
        >
          {/* the name, inside the image over its shade (the mask's foot sits ~0.18em under the baseline) */}
          <div className="absolute" style={{ left: TITLE_INSET - titleSize * 0.05, bottom: TITLE_INSET - titleSize * 0.18 }}>
            {projects.map((pr, i) => (
              <TitleLine key={pr.number} s={s} i={i} color={INK} size={titleSize} />
            ))}
          </div>
        </Plate>

        <Progress s={s} thickness={Math.max(1.5, 1 / scale)} className="absolute" style={{ left: M, top: PLATE.y + PLATE.h + 22, width: 1920 - M * 2 }} />

        <motion.div
          className="absolute flex items-start font-['Satoshi',sans-serif] font-medium leading-[1.2] text-[#fffff9]"
          style={{ left: M, top: RAIL_Y, width: 1920 - M * 2, fontSize: legible(20, 12.5, scale), ...rail }}
        >
          <Counter s={s} className="shrink-0" />
          {/* starts on the plate's left edge, like everything that belongs to the image */}
          <span className="absolute top-0" style={{ left: PLATE.x - M }}>
            <Tags s={s} className="whitespace-nowrap" />
          </span>
          <CaseLink s={s} active={active} className="ml-auto" />
        </motion.div>
      </StageCanvas>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait / short landscape) ───────────────────────── */

type Box = ReturnType<typeof compactBox>;

/** Everything in viewport px, against the *small* viewport so nothing sits under the URL bar. */
function compactBox(vw: number, vh: number) {
  const land = vw / vh >= 1;
  const pad = Math.min(64, Math.max(22, vw * 0.07));
  const top0 = land ? 70 : 74; // clear of the nav row
  const bottom0 = vh - (land ? 14 : 22);
  const label = land ? 20 : Math.min(40, Math.max(24, vw * 0.074));
  const labelH = label * 1.1;
  const rail = land ? 34 : 62;
  const gapA = land ? 10 : 16;
  const gapB = land ? 12 : 18;
  const w = vw - pad * 2;
  const room = bottom0 - top0 - labelH - gapA - gapB - rail;
  // phones on their side are height-bound; a wide-but-roomy window (small laptop, split screen) gets a fuller plate
  const h = Math.max(120, Math.min(room, w * (land ? 0.6 : 1.38)));
  const top = top0 + Math.max(0, bottom0 - top0 - (labelH + gapA + h + gapB + rail)) * 0.45;
  return { vw, vh, land, pad, w, h, label, labelH, labelY: top, plateY: top + labelH + gapA, railY: top + labelH + gapA + h + gapB };
}

function CompactHeading({ s, b, strong, weak }: { s: P; b: Box; strong: string; weak: string }) {
  const size = Math.min(b.vw * 0.115, b.vh * 0.08);
  const x = useKeys(s, LABEL, [b.vw / 2, b.pad]);
  const y = useKeys(s, LABEL, [b.vh * 0.42, b.labelY]);
  const scale = useKeys(s, LABEL, [1, b.label / size]);
  const shift = useGlide(s, LABEL, ["-50%", "0%"]);
  const promote = usePromote(s, LABEL[0] - 0.03, LABEL[1] + 0.01);
  const filter = useTravelBlur(s, 4);
  return (
    <motion.div className="absolute left-0 top-0" style={{ x, y, willChange: promote }}>
      <motion.div
        className="flex gap-[0.3em] whitespace-nowrap font-['Satoshi',sans-serif] font-black capitalize leading-[1.1] tracking-[-0.03em]"
        style={{ fontSize: size, x: shift, scale, filter, transformOrigin: "0 0" }}
      >
        <Rise s={s} range={[-0.56, -0.12]} color={strong}>
          Selected
        </Rise>
        <Rise s={s} range={[-0.46, -0.02]} color={weak}>
          Work
        </Rise>
      </motion.div>
    </motion.div>
  );
}

function WorkCompact({ s }: { s: P }) {
  const { w: vw, sh } = useViewport();
  const b = compactBox(vw, sh);
  const active = useActive(s);
  const count = useChrome(s, 0);
  const rail = useChrome(s, 1);
  const inset = b.land ? 14 : 16;
  const titleSize = useTitleSize(b.w - inset * 2, Math.min(b.w * 0.21, b.h * 0.24));

  return (
    <>
      <CompactHeading s={s} b={b} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={s} range={CURTAIN} color="#030301" ease={easeSoft}>
        <CompactHeading s={s} b={b} strong={INK} weak={DIM} />
      </Curtain>

      <div className="absolute inset-x-0 top-0 font-['Satoshi',sans-serif] text-[#fffff9]" style={{ height: sh }}>
        <motion.div
          className="absolute flex items-end justify-end text-[13px] font-medium"
          style={{ right: b.pad, top: b.labelY, height: b.labelH, paddingBottom: b.label * 0.12, opacity: count.opacity }}
        >
          <Counter s={s} />
        </motion.div>

        <Plate
          s={s}
          strips={b.land ? 6 : 4}
          overlap={2}
          active={active}
          sizes={`${Math.round(b.w)}px`}
          className="press rounded-[10px]"
          style={{ left: b.pad, top: b.plateY, width: b.w, height: b.h }}
        >
          <div className="absolute" style={{ left: inset - 3, bottom: inset - 6 }}>
            {projects.map((pr, i) => (
              <TitleLine key={pr.number} s={s} i={i} color={INK} size={titleSize} />
            ))}
          </div>
          {/* touch has no trailing disc: a fixed badge says the plate opens */}
          <motion.div
            className="absolute flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#fffff9] text-[#030301]"
            style={{ right: inset - 2, top: inset - 2, opacity: rail.opacity }}
          >
            <Arrow className="h-[18px] w-[18px]" />
          </motion.div>
        </Plate>

        <motion.div className="absolute" style={{ left: b.pad, top: b.railY, width: b.w, ...rail }}>
          <Progress s={s} thickness={1} className="relative w-full" />
          {/* the longest tag line is 24.3em: sized so it always sets on one line and the link below never moves */}
          <div
            className={`mt-[11px] flex font-medium leading-[1.3] ${b.land ? "items-start justify-between gap-6" : "flex-col items-start gap-[7px]"}`}
            style={{ fontSize: b.land ? 14 : Math.min(15, b.w / 24.8) }}
          >
            <Tags s={s} className="whitespace-nowrap" />
            <CaseLink s={s} active={active} align={b.land ? "end" : "start"} className="nav-hit shrink-0" />
          </div>
        </motion.div>
      </div>
    </>
  );
}

/* ───────────────────────── The timed opening ───────────────────────── */

const INTRO_S = WORK.intro / WORK.perSecond; // seconds the opening takes (~2.1)
const REWIND = 1.8; // × speed going back

/**
 * Seconds into the opening. Starts the moment the section pins ("Selected
 * Work" has risen on the light page), rewinds once the scroll goes back far
 * enough that the heading starts sinking, and snaps home if the page is left
 * well upward while a rewind is still running. Landing past the opening (a
 * reload, the Work link) shows it finished.
 */
function useOpeningClock(scene: P) {
  const clock = useMotionValue(0);
  const reduce = useReducedMotion();
  const dir = useRef<"in" | "out">("out");
  const run = useRef<{ stop: () => void } | null>(null);

  const go = (to: number) => {
    run.current?.stop();
    const from = clock.get();
    const duration = Math.abs(to - from) / (to > from ? 1 : REWIND);
    if (reduce || duration < 0.01) clock.set(to);
    else run.current = animate(clock, to, { duration, ease: "linear" });
  };
  const check = (v: number) => {
    if (v >= 0 && dir.current !== "in") {
      dir.current = "in";
      go(INTRO_S);
    } else if (v < WORK.off && dir.current === "in") {
      dir.current = "out";
      go(0);
    }
    if (v < WORK.home && clock.get() > 0) {
      run.current?.stop();
      clock.set(0);
    }
  };
  useMotionValueEvent(scene, "change", check);
  useEffect(() => {
    const v = scene.get();
    if (v > 0 && workScrollV(v) > WORK.intro + 0.01) {
      dir.current = "in";
      clock.set(INTRO_S);
    } else check(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotionValueEvent(clock, "change", (c) => setWorkPlay(Math.min(WORK.intro, c * WORK.perSecond)));
  useEffect(
    () => () => {
      run.current?.stop();
      setWorkPlay(0);
    },
    []
  );
  return clock;
}

/**
 * Scene units from the slide-in (scroll), the timed opening (clock) and the
 * project beats after it (scroll). The opening and the scroll past it are
 * added, so scrolling on before the opening has finished never jumps.
 */
function useWorkScene(t: SectionTimeline) {
  const scene = useScene(t);
  const clock = useOpeningClock(scene);
  return useTransform([scene, clock], ([v, c]: number[]) => {
    const opening = Math.min(WORK.intro, c * WORK.perSecond);
    // back in the slide-in: the heading's own rise, unless the opening is still rewinding over it
    if (v < 0) return opening > 0 ? opening : v;
    return opening + Math.max(0, workScrollV(v) - WORK.intro);
  });
}

function WorkScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const s = useWorkScene(t);
  return compact ? <WorkCompact s={s} /> : <WorkStage s={s} />;
}

export function WorkSequence() {
  return (
    <Section id="work" className="bg-[#f9f9f9]">
      {(t) => (
        <div className="absolute inset-0 bg-[#f9f9f9]">
          <WorkScene t={t} />
        </div>
      )}
    </Section>
  );
}
