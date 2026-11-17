import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useIsCompact, useStageScale, useViewport, STAGE_H, STAGE_W, type SectionTimeline } from "../../lib/hooks";
import { setContactPlay } from "../../lib/sections";
import { EASE_OUT, easeOut, easeSoft, useGlide, useKeyed, useScene, usePromote } from "../../lib/motion";
import { useGlyphs } from "../../lib/glyphs";
import { Section, StageCanvas } from "./Stage";
import imgDesigner from "../../assets/contact-portrait.webp";

/* ════════════════════════════════════════════════════════════════════
 * CONTACT
 *
 *  -1 → 0  the full-bleed photo slides over the last project, the intro
 *          line fades up on it
 *  0.08    intro out; 0.12 → 0.45 the photo shrinks into a card and the
 *          white page is simply *revealed* around it (no grey crossfade)
 *  0.40    the final frame arrives as one staggered wave, then holds
 *
 * The photo window lives in viewport space (it used to be inside a
 * "cover"-scaled stage, which cropped the footer on ultrawide screens and
 * pushed it flush to the edge on 16:10). The window clips, the photo
 * inside is its own layer while it moves, so the shrink is composited —
 * no re-raster of a full-screen photo per frame.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;
type Box = { x: number; y: number; w: number; h: number };

const IMG_W = 1672; // the photo, natural size
const IMG_H = 941;
const EMAIL = "zeesho33zeesho33@gmail.com";
const cover = (w: number, h: number) => Math.max(w / IMG_W, h / IMG_H);

const SHRINK = [0.12, 0.45];
const SOCIALS = [
  { name: "Ig", label: "Instagram", url: "https://www.instagram.com/awesomaa1" },
  { name: "In", label: "LinkedIn", url: "https://www.linkedin.com/in/awesomaa1/" },
  { name: "Be", label: "Behance", url: "https://www.behance.net/awesomaa1" },
];

/*
 * The intro frame (desktop) is one group — "Your Go To" · the face · "Designer" — centred on the page,
 * with both words the same distance from the face. "Your Go To" is wider than "Designer" (≈606 vs
 * ≈496 stage px at 118px), so for the group to be centred the face has to sit half the difference
 * right of the page centre: the photo is nudged right by GROUP_SHIFT (the backdrop below fills what
 * that uncovers), and it eases back to centre as it shrinks into its card.
 */
const GROUP_SHIFT = 55; // stage px: (606 − 496) / 2
const WORD_GAP = 265; // stage px from the face's centre line to each word

/*
 * The full-screen photo is shown whole — hair to hands — at the screen's full height, never cropped
 * top and bottom. On a screen wider than the photo (anything past 16:9) the sides are filled with the
 * photo's own backdrop: BACKDROP is its left/right edge colour, sampled top to bottom (the two edges
 * match), and the photo's edges fade into it, so there is no seam.
 */
const BACKDROP =
  "linear-gradient(to bottom, #323232 0%, #3a3a3a 10.6%, #454545 25%, #4e4e4e 50%, #525252 74%, #505050 89%, #4d4d4d 100%)";
const EDGE_FADE = "linear-gradient(to right, transparent 0%, #000 4%, #000 96%, transparent 100%)";

/*
 * Compact landscape (phones on their side, small laptop windows): the photo card and the text column
 * beside it are one group. The column is held to a readable width (LAND_COL) and the whole group is
 * centred, so a wide screen doesn't leave the right side empty.
 */
const LAND_COL = 420; // = the call-to-action's max width, the column's widest line
function landLayout(vw: number, vh: number) {
  const h = vh * 0.62;
  const w = h / 1.12;
  const side = Math.max(vw * 0.07, 24);
  const pad = Math.min(64, Math.max(22, vw * 0.07)); // the column's own side padding (matches its CSS)
  const col = Math.min(LAND_COL, vw - 2 * side - w - pad);
  const x = Math.max(side, (vw - (w + pad + col)) / 2);
  return { box: { x, y: (vh - h) / 2, w, h }, width: pad + col + pad };
}

/** Portrait screens at least this tall get the photo in the middle (see ContactCompact). */
const TALL_VH = 760;

/** Where the photo card settles, in viewport px. */
function cardBox(vw: number, vh: number, compact: boolean): Box {
  if (!compact) {
    const s = Math.min(vw / STAGE_W, vh / STAGE_H);
    const w = 494 * s;
    const h = 561 * s;
    return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
  }
  if (vw / vh >= 1) return landLayout(vw, vh).box;
  // a little smaller on short phones (iPhone SE class), so the footer still fits under the column
  const h = Math.min(vw * 0.58, vh * (vh < 640 ? 0.22 : 0.28));
  const w = h / 1.12;
  // tall phones: the card sits in the middle of the screen, the headline above it and the actions below
  if (vh >= TALL_VH) {
    const th = Math.min(vw * 0.52, vh * 0.25);
    const tw = th / 1.12;
    return { x: (vw - tw) / 2, y: (vh - th) / 2, w: tw, h: th };
  }
  const cy = Math.max(h / 2 + 88, vh * 0.225);
  return { x: (vw - w) / 2, y: cy - h / 2, w, h };
}

/* ───────────────────────── Photo window (both layouts) ───────────────────────── */

function PhotoWindow({ s, compact }: { s: P; compact: boolean }) {
  const box = (vw: number, vh: number) => cardBox(vw, vh, compact);
  const k = SHRINK;
  const sx = useKeyed(s, k, (vw, vh) => [1, box(vw, vh).w / vw], easeSoft);
  const sy = useKeyed(s, k, (vw, vh) => [1, box(vw, vh).h / vh], easeSoft);
  const tx = useKeyed(s, k, (vw, vh) => [0, box(vw, vh).x + box(vw, vh).w / 2 - vw / 2], easeSoft);
  const ty = useKeyed(s, k, (vw, vh) => [0, box(vw, vh).y + box(vw, vh).h / 2 - vh / 2], easeSoft);
  // exactly the inverse of the window's scale on every frame, so the photo inside is never stretched:
  // eased separately from 1 → vw/w, the two only cancelled at the ends, and mid-move the photo went
  // ~40% wider than it is tall and snapped back (the "glitch" in the shrink)
  const counterX = useTransform(sx, (v) => 1 / v);
  const counterY = useTransform(sy, (v) => 1 / v);
  // the intro's group shift (desktop only), in viewport px
  const shift = (vw: number, vh: number) => (compact ? 0 : GROUP_SHIFT * Math.min(vw / STAGE_W, vh / STAGE_H));
  const photoX = useKeyed(s, k, (vw, vh) => [shift(vw, vh), 0], easeSoft);
  // the photo is laid out at full screen height (FIT), so it shrinks from there to covering its card
  const photoScale = useKeyed(s, k, (vw, vh) => {
    const b = box(vw, vh);
    return [1, cover(b.w, b.h) / (vh / IMG_H)];
  }, easeSoft);
  const shade = useGlide(s, [-0.4, 0, 0.3, 0.45], [0.35, 0.25, 0.25, 0]);
  const promote = usePromote(s, SHRINK[0] - 0.04, SHRINK[1] + 0.01);

  return (
    <motion.div className="absolute inset-0" style={{ x: tx, y: ty, scaleX: sx, scaleY: sy, willChange: promote }}>
      <div className="absolute inset-0 overflow-hidden" style={{ background: BACKDROP }}>
        <motion.div className="absolute inset-0" style={{ scaleX: counterX, scaleY: counterY }}>
          <motion.img
            src={imgDesigner}
            alt="Muhammad Zeeshan Arshad"
            decoding="async"
            draggable={false}
            className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
            style={{ height: "100%", width: "auto", maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE, x: photoX, scale: photoScale, willChange: promote }}
          />
        </motion.div>
        <motion.div className="absolute inset-0 bg-black" style={{ opacity: shade }} />
      </div>
    </motion.div>
  );
}

/* ───────────────────────── Shared pieces ───────────────────────── */

/** final-frame element k of a staggered wave (footer; the rest animates itself, but still waits for its turn to be clickable) */
function useWave(s: P, k: number) {
  const start = 0.4 + [0, 0.035, 0.06, 0.08][k];
  const keys = [start, start + 0.18];
  const opacity = useGlide(s, keys, [0, 1]);
  // not clickable while invisible (it sits over the photo during the intro)
  const pointerEvents = useTransform(opacity, (v) => (v > 0.6 ? "auto" : "none"));
  return { opacity, y: useGlide(s, keys, [32, 0]), pointerEvents };
}

/** Only the click gate of a wave slot: the content inside animates on its own. */
function useGate(s: P, k: number) {
  const start = 0.4 + [0, 0.035, 0.06, 0.08][k];
  return { pointerEvents: useTransform(s, (v) => (v > start + 0.06 ? "auto" : "none")) };
}

/**
 * A line that rises out of a mask (a box that clips what is below it). `start` is where on the
 * timeline it begins; the 0.14 span is a little over a screen of scroll, on a strong ease-out.
 */
function MaskLine({ s, start, className = "", children }: { s: P; start: number; className?: string; children: ReactNode }) {
  // The line sets tight (84-100% line-height), so the type's descenders ("g" in "Together" and "Ig") and
  // ascenders reach past its own box. The mask gets generous room both ways, and the travel is that room
  // plus the line itself, so a word is still fully hidden before it starts rising. The sides get room too:
  // negative letter-spacing pulls the last letter (the "e" of "Be") out past the end of its own box.
  const y = useTransform(s, [start, start + 0.14], ["calc(100% + 0.5em)", "calc(0% + 0em)"], { ease: easeOut });
  return (
    <div className={`-mx-[0.1em] -mb-[0.32em] -mt-[0.12em] overflow-hidden px-[0.1em] pb-[0.32em] pt-[0.12em] ${className}`}>
      <motion.div style={{ y }}>{children}</motion.div>
    </div>
  );
}

/*
 * The intro's entrance plays by itself the moment the photo has arrived: it is a clock (seconds since
 * the section came into view) rather than a position on the scroll, so it takes the same time however
 * fast the page is scrolled. Scrolling on still takes the words away, tied to the scroll; scrolling
 * back above the section plays the same motion in reverse (the last letter leaves first), and it plays
 * forward again on return.
 */
const INTRO_STAGGER = 0.5; // s from the first letter to the last
const INTRO_LETTER = 1.1; // s for one letter to arrive
const SLIDE_S = 1.9; // portrait phones: seconds for a whole word to glide in
const SLIDE_LAG = 0.35; // …and how long the second word waits behind the first
const INTRO_TOTAL = Math.max(INTRO_STAGGER + INTRO_LETTER, SLIDE_LAG + SLIDE_S);

/*
 * Coming back from the final frame (the timed play rewinding), the words don't un-leave backwards:
 * the moment the rewind starts they are swapped, while hidden in their masks, from "gone through the
 * far side" to "not arrived yet", and once the photo is completely full again they make the very same
 * entrance as the first time — same letters, same stagger, same speed. (They used to start while the
 * photo was still visibly growing back, so the words landed on a half-sized picture.)
 */
const REPLAY_AT = SHRINK[0]; // authored progress where the photo is back to full screen: the words come back in

function useIntroClock(s: P, leaveOn: P) {
  const clock = useMotionValue(0);
  const reduce = useReducedMotion();
  const dir = useRef<"in" | "out">("out");
  const run = useRef<{ stop: () => void } | null>(null);
  const replay = useRef(false);

  const go = (to: number) => {
    run.current?.stop();
    const from = clock.get();
    // the same speed both ways: it takes as long as the distance still to cover
    const duration = Math.abs(to - from);
    if (reduce || duration < 0.01) clock.set(to);
    else run.current = animate(clock, to, { duration, ease: "linear" });
  };

  useMotionValueEvent(leaveOn, "change", (on) => {
    if (on === 0) {
      run.current?.stop();
      clock.set(0);
      dir.current = "out";
      replay.current = true;
    } else if (replay.current) {
      // played forward again before the words came back: they count as arrived, and leave as usual
      replay.current = false;
      run.current?.stop();
      clock.set(INTRO_TOTAL);
      dir.current = "in";
    }
  });

  useMotionValueEvent(s, "change", (v) => {
    if (v >= -0.3 && dir.current !== "in" && (!replay.current || v <= REPLAY_AT)) {
      replay.current = false;
      dir.current = "in";
      go(INTRO_TOTAL);
    } else if (v < -0.42 && dir.current === "in") {
      // scrolled back towards "Selected Work": the words go back out the way they came, letter by letter
      dir.current = "out";
      go(0);
    }
  });
  return clock;
}

/** One letter of the intro: arrives into its place from above or below (on the clock), leaves through the far side (on the scroll). */
function IntroLetter({ s, clock, leaveOn, i, n, kern, from, children }: { s: P; clock: P; leaveOn: P; i: number; n: number; kern: number; from: "top" | "bottom"; children: string }) {
  // the two words cross: one drops in from above and leaves downward, the other rises from below and leaves upward.
  // Letters follow each other toward the photo (the left word runs left → right, the right word right → left).
  const t = (from === "top" ? i : n - 1 - i) / Math.max(1, n - 1);
  const o = 0.07 + t * 0.07; // departure, on the scroll
  const d = from === "top" ? -1 : 1;
  const y = useTransform([clock, s, leaveOn], ([c, v, on]: number[]) => {
    // On the final frame the words are always gone, whatever state the rewind bookkeeping is in (v ≥ 0.3
    // is past every letter's departure). This has to return outright: at the start of a rewind the clock
    // is already back at "not arrived" (+112%) while this frame counts them as "left" (−112%), and the
    // two used to add up to 0 — the words sat fully visible on the small photo until it grew back.
    if (v >= 0.3) return `${-d * 112}%`;
    const p = Math.min(1, Math.max(0, (c - t * INTRO_STAGGER) / INTRO_LETTER));
    const arrive = (1 - easeOut(p)) * d * 112;
    const q = Math.min(1, Math.max(0, (v - o) / 0.13));
    const leave = on * easeSoft(q) * -d * 112;
    return `${arrive + leave}%`;
  });
  return (
    <motion.span className="inline-block" style={{ y, marginLeft: kern ? `${kern}em` : undefined }}>
      {children === " " ? " " : children}
    </motion.span>
  );
}

/** A word of the intro, set letter by letter in the site's type (kerning kept). */
function IntroWord({ s, clock, leaveOn, text, track, from, className, style }: { s: P; clock: P; leaveOn: P; text: string; track: number; from: "top" | "bottom"; className: string; style?: CSSProperties }) {
  const { kern } = useGlyphs(text, track);
  const chars = [...text];
  return (
    <div aria-label={text} className={className} style={{ ...style, letterSpacing: `${track}em` }}>
      <div aria-hidden className="-mb-[0.16em] overflow-hidden pb-[0.16em]">
        {chars.map((ch, i) => (
          <IntroLetter key={i} s={s} clock={clock} leaveOn={leaveOn} i={i} n={chars.length} kern={kern[i] ?? 0} from={from}>
            {ch}
          </IntroLetter>
        ))}
      </div>
    </div>
  );
}

/**
 * Portrait phones: a whole word slides in from its own side of the screen (the first from the left,
 * the second from the right, a beat behind) and leaves the same way. Same clock and the same final-frame
 * guard as the letters.
 */
function IntroSlide({ s, clock, leaveOn, text, track, side, delay, className }: { s: P; clock: P; leaveOn: P; text: string; track: number; side: -1 | 1; delay: number; className: string }) {
  const x = useTransform([clock, s, leaveOn], ([c, v, on]: number[]) => {
    const p = Math.min(1, Math.max(0, (c - delay) / SLIDE_S));
    const arrive = (1 - easeOut(p)) * side * 110;
    const q = Math.min(1, Math.max(0, (v - 0.07) / 0.2));
    const leave = (v >= 0.3 ? 1 : on * easeSoft(q)) * side * 110;
    return `${arrive + leave}vw`;
  });
  return (
    <motion.div aria-label={text} className={className} style={{ x, letterSpacing: `${track}em` }}>
      {text}
    </motion.div>
  );
}

/** The call-to-action's own reveal: its plate is wiped open from the left, a beat after the headline. */
function useWipe(s: P, start: number) {
  const clipPath = useTransform(s, [start, start + 0.12], ["inset(0 100% 0 0)", "inset(0 0% 0 0)"], { ease: easeOut });
  return { clipPath };
}

function ArrowRight() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden className="h-[1.1em] w-[1.1em]">
      <path d="M4 12h15M13 6l6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

function Cta({ className }: { className: string }) {
  return (
    <a
      href={`mailto:${EMAIL}`}
      className={`press group flex items-center justify-center gap-3 bg-[#2C2C2C] font-['Satoshi',sans-serif] font-medium text-[#FCFCFC] transition-colors duration-300 ease-out hover:bg-[#030301] ${className}`}
    >
      start a conversation
      <span className="-ml-1 transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-1">
        <ArrowRight />
      </span>
    </a>
  );
}

/** "or copy the address" — swaps to a confirmation, then back. */
function CopyEmail({ className }: { className: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.href = `mailto:${EMAIL}`;
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`relative inline-grid text-left font-['Satoshi',sans-serif] font-medium text-[#6f6f6c] transition-colors duration-200 hover:text-[#2c2c2c] ${className}`}
    >
      <AnimatePresence initial={false}>
        <motion.span
          key={copied ? "done" : "copy"}
          className="col-start-1 row-start-1 whitespace-nowrap"
          initial={{ opacity: 0, transform: "translateY(6px)", filter: "blur(2px)" }}
          animate={{ opacity: 1, transform: "translateY(0px)", filter: "blur(0px)" }}
          exit={{ opacity: 0, transform: "translateY(-6px)", filter: "blur(2px)" }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
          aria-live="polite"
        >
          {copied ? "Copied to clipboard" : <span className="draw-line">or copy {EMAIL}</span>}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

function Socials({ className, linkClass, s, start = 0.46 }: { className: string; linkClass: string; s?: P; start?: number }) {
  return (
    <div className={className}>
      {SOCIALS.map((so, i) => {
        const link = (
          <a href={so.url} target="_blank" rel="noopener noreferrer" aria-label={so.label} className={`draw-line draw-line-thin block ${linkClass}`}>
            {so.name}
          </a>
        );
        // the mask takes the link's type size: its room for descenders is measured in em of that type
        return s ? (
          <MaskLine key={so.name} s={s} start={start + i * 0.03} className={linkClass}>
            {link}
          </MaskLine>
        ) : (
          <div key={so.name}>{link}</div>
        );
      })}
    </div>
  );
}

function FooterNav({ className }: { className?: string }) {
  const go = (section: string) => window.dispatchEvent(new CustomEvent("portfolio:navigate", { detail: section }));
  return (
    <nav aria-label="Footer" className={className}>
      {[
        ["Home", "index"],
        ["About", "about"],
        ["Work", "work"],
        ["Contact", "contact"],
      ].map(([label, id]) => (
        // this footer lives on the Contact frame, so Contact is the current section: bold; the others lighter
        <button
          key={id}
          type="button"
          onClick={() => go(id)}
          aria-current={id === "contact" ? "page" : undefined}
          className={`nav-hit draw-line text-[clamp(13px,3.9vw,15px)] min-[900px]:text-[clamp(15px,1.2vw,20px)] leading-none tracking-[0.005em] text-[#2c2c2c] transition-opacity duration-200 hover:opacity-100 ${id === "contact" ? "font-bold" : "font-normal opacity-60"}`}
        >
          <span className="nav-label" data-label={label}>
            {label}
          </span>
        </button>
      ))}
    </nav>
  );
}

const big = "font-['Satoshi',sans-serif] whitespace-nowrap font-black capitalize leading-[1.02] text-[#D6D6D3]";

/* ───────────────────────── Desktop ───────────────────────── */

function ContactStage({ s, leaveOn }: { s: P; leaveOn: P }) {
  const clock = useIntroClock(s, leaveOn);
  const g1 = useGate(s, 1);
  const g2 = useGate(s, 2);
  const w3 = useWave(s, 3);
  const wipe = useWipe(s, 0.455);
  const fade = useGlide(s, [0.5, 0.64], [0, 1]);
  const scale = useStageScale();

  return (
    <>
      <PhotoWindow s={s} compact={false} />

      <StageCanvas>
        {/* both words the same distance (WORD_GAP) from the face, which sits GROUP_SHIFT right of centre,
            so the whole group — words and face — is centred on the page */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2">
          <IntroWord s={s} clock={clock} leaveOn={leaveOn} text="Your Go To" track={-0.02} from="top" className={`${big} normal-case w-1/2 shrink-0 text-right text-[118.172px]`} style={{ paddingRight: WORD_GAP - GROUP_SHIFT }} />
          <IntroWord s={s} clock={clock} leaveOn={leaveOn} text="Designer" track={-0.02} from="bottom" className={`${big} normal-case w-1/2 shrink-0 text-[118.172px]`} style={{ paddingLeft: WORD_GAP + GROUP_SHIFT }} />
        </div>

        {/* The two columns mirror each other around the photo (same width, same gap) and share its
            horizontal axis, so the whole group — text, photo, socials — sits dead-centre in the page. */}
        <div className="absolute left-[330px] top-1/2 flex w-[351px] -translate-y-1/2 flex-col items-start">
          <div className="mb-[40px] font-['Satoshi',sans-serif] text-[80px] font-black capitalize leading-[84%] tracking-[-1.6px]">
            <MaskLine s={s} start={0.4} className="text-[#8B8B8B]">Lets</MaskLine>
            <MaskLine s={s} start={0.43} className="text-[#8B8B8B]">Do Work</MaskLine>
            <MaskLine s={s} start={0.46} className="text-[#2C2C2C]">Together.</MaskLine>
          </div>
          <motion.div className="w-full" style={g1}>
            <motion.div style={wipe}>
              <Cta className="w-[351px] p-5 text-[20px]" />
            </motion.div>
            <motion.div style={{ opacity: fade }}>
              <CopyEmail className="mt-4 text-[17px]" />
            </motion.div>
          </motion.div>
        </div>

        <motion.div className="absolute left-[1239px] top-1/2 flex w-[351px] -translate-y-1/2 flex-col items-start" style={g2}>
          <motion.div style={{ opacity: fade }} className="mb-6 font-['Satoshi',sans-serif] text-[24px] font-medium capitalize tracking-[-0.461px] text-[#939393]">
            socials
          </motion.div>
          <Socials
            s={s}
            start={0.47}
            className="flex w-full justify-between"
            linkClass="font-['Satoshi',sans-serif] text-[92.144px] font-bold leading-[92.144px] tracking-[-4.607px] text-[#2C2C2C]"
          />
        </motion.div>
      </StageCanvas>

      {/* footer pinned to the real viewport bottom, not the letterboxed stage */}
      <motion.div
        className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1920px] items-center justify-between pb-[max(clamp(20px,2.1vw,40px),env(safe-area-inset-bottom))] pl-[max(clamp(20px,5vw,96px),env(safe-area-inset-left))] pr-[max(clamp(20px,5vw,96px),env(safe-area-inset-right))] font-['Satoshi',sans-serif] font-medium text-[#2c2c2c]"
        style={{ ...w3, fontSize: `${Math.max(13, 20 * scale)}px` }}
      >
        <div>© 2026 AWESOMAA1. All rights reserved.</div>
        <FooterNav className="flex gap-[clamp(18px,1.5vw,28px)]" />
      </motion.div>
    </>
  );
}

/* ───────────────────────── Compact ───────────────────────── */

function ContactCompact({ s, leaveOn }: { s: P; leaveOn: P }) {
  const { w: vw, h: vh } = useViewport();
  const land = vw / vh >= 1;
  const b = cardBox(vw, vh, true);
  const clock = useIntroClock(s, leaveOn);
  const g1 = useGate(s, 1);
  const g2 = useGate(s, 2);
  const w3 = useWave(s, 3);
  const wipe = useWipe(s, 0.455);
  const fade = useGlide(s, [0.5, 0.64], [0, 1]);
  // portrait intro: a soft dark base under the words, so they read on the suit; gone once the words leave
  const scrim = useGlide(s, [-0.4, 0, 0.07, 0.25], [0, 1, 1, 0]);

  const pad = "pl-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))] pr-[max(clamp(22px,7vw,64px),env(safe-area-inset-right))]";
  const introType = "text-[clamp(44px,min(15.5vw,12svh),160px)]";
  const tall = !land && vh >= TALL_VH;
  const headline = (
    <div className="font-['Satoshi',sans-serif] text-[clamp(34px,min(12.5vw,6.5svh),84px)] font-black capitalize leading-[0.92] tracking-[-0.03em]">
      <MaskLine s={s} start={0.4} className="text-[#8B8B8B]">Lets Do Work</MaskLine>
      <MaskLine s={s} start={0.44} className="text-[#2C2C2C]">Together.</MaskLine>
    </div>
  );

  return (
    <>
      <PhotoWindow s={s} compact />

      {/*
        Portrait: the words sit at the foot of the photo, left-aligned, clear of the face (centred, they
        ran across the beard). Landscape keeps them centred, the two words crossing.
      */}
      {!land && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[58svh] bg-gradient-to-t from-black/60 via-black/25 to-transparent"
          style={{ opacity: scrim }}
        />
      )}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 flex h-[100svh] flex-col ${land ? "items-start justify-center" : "items-center justify-end text-center pb-[max(11svh,calc(env(safe-area-inset-bottom)+40px))]"} ${pad}`}
      >
        {land ? (
          <>
            <IntroWord s={s} clock={clock} leaveOn={leaveOn} text="Your Go To" track={-0.04} from="top" className={`${big} normal-case ${introType}`} />
            <IntroWord s={s} clock={clock} leaveOn={leaveOn} text="Designer" track={-0.04} from="bottom" className={`${big} normal-case self-end ${introType}`} />
          </>
        ) : (
          <>
            <IntroSlide s={s} clock={clock} leaveOn={leaveOn} text="Your Go To" track={-0.04} side={-1} delay={0} className={`${big} normal-case ${introType}`} />
            <IntroSlide s={s} clock={clock} leaveOn={leaveOn} text="Designer" track={-0.04} side={1} delay={SLIDE_LAG} className={`${big} normal-case ${introType}`} />
          </>
        )}
      </div>

      {/* tall phones: the headline sits just above the photo (centre of the screen), bottom-aligned to it */}
      {tall && (
        <div className={`absolute inset-x-0 top-0 flex items-end justify-center text-center ${pad}`} style={{ height: b.y - 22 }}>
          {headline}
        </div>
      )}

      <div
        className={`absolute top-0 flex h-[100svh] flex-col ${land ? "justify-center" : "items-center text-center"} pb-[max(20px,3svh,env(safe-area-inset-bottom))] ${pad}`}
        // portrait: on a wide portrait screen (tablets) the column is held to a readable width and
        // centred under the photo, instead of hugging the left edge
        style={land ? { left: b.x + b.w, width: landLayout(vw, vh).width } : { left: 0, right: 0, marginInline: "auto", maxWidth: 560, paddingTop: b.y + b.h + (vh >= TALL_VH ? 26 : 30) }}
      >
        {!tall && headline}

        <motion.div className={`w-full max-w-[420px] ${tall ? "" : "mt-[clamp(14px,2.6svh,28px)]"}`} style={g1}>
          <motion.div style={wipe}>
            <Cta className="w-full p-[clamp(14px,2.2svh,20px)] text-[clamp(16px,4.4vw,20px)]" />
          </motion.div>
          <motion.div style={{ opacity: fade }}>
            <CopyEmail className="mt-3 text-[14px]" />
          </motion.div>
        </motion.div>

        <motion.div
          className={land ? "mt-[clamp(14px,2.6svh,32px)]" : "relative mt-[clamp(16px,2.8svh,36px)] w-full max-w-[420px] pt-[clamp(10px,2svh,22px)]"}
          style={g2}
        >
          {/* the divider is part of the final frame: it fades in with it (always drawn, it ran as a faint line through the intro words) */}
          {!land && <motion.div aria-hidden className="absolute inset-x-0 top-0 h-px bg-[#2c2c2c]/10" style={{ opacity: fade }} />}
          <motion.div style={{ opacity: fade }} className="mb-1 font-['Satoshi',sans-serif] text-[15px] font-medium capitalize text-[#939393]">
            socials
          </motion.div>
          <Socials
            s={s}
            start={0.47}
            className={land ? "flex gap-4" : "flex w-full justify-center gap-[clamp(28px,10vw,48px)]"}
            linkClass={`font-['Satoshi',sans-serif] ${land ? "text-[clamp(40px,min(15vw,7svh),88px)]" : "text-[clamp(36px,min(12vw,5.6svh),76px)]"} font-bold leading-[1] tracking-[-0.05em] text-[#2C2C2C]`}
          />
        </motion.div>

        <motion.div className={`flex flex-col gap-2 pt-4 font-['Satoshi',sans-serif] text-[13px] font-medium text-[#2c2c2c] ${land ? "" : "mt-auto items-center text-center"}`} style={w3}>
          {/* below 768px the menu button in the top bar already carries the links: the footer is just the line below */}
          <FooterNav className="hidden gap-6 md:flex" />
          <div className="opacity-70">© 2026 AWESOMAA1. All rights reserved.</div>
        </motion.div>
      </div>
    </>
  );
}

/*
 * The transition — the words leaving, the photo shrinking into its card, the final frame arriving
 * (authored 0.07 → 0.7 of the timeline above) — is a timed play, not scrubbed by the scroll: a
 * little scroll into the pinned section starts it and it always takes PLAY_S seconds, however fast
 * or slow the page is scrolled. Scrolling back to the top of the section plays it in reverse, a
 * little quicker. The slide-in over "Selected Work" (scene < 0) is still tied to the scroll.
 *
 * At 0.9 s the photo crossed the screen into its card in under half a second, which read as a jump;
 * at 1.9 s it dragged. 1.35 s gives the shrink about 0.7 s.
 */
const PLAY_S = 1.35;
const REWIND_S = 1.05;
const FROM = 0.07;
const TO = 0.7;
const ON = 0.08; // pinned progress that starts the play (~1/8 of a screen)
const OFF = 0.04; // …and the one that rewinds it

function useTimedScene(scene: P) {
  const clock = useMotionValue(0); // 0 → 1 over the play
  const leaveOn = useMotionValue(1); // 0 while rewinding: the intro words replay their entrance instead
  const reduce = useReducedMotion();
  const dir = useRef<"in" | "out">("out");
  const run = useRef<{ stop: () => void } | null>(null);

  const go = (to: number) => {
    run.current?.stop();
    const from = clock.get();
    const duration = Math.abs(to - from) * (to > from ? PLAY_S : REWIND_S);
    if (reduce || duration < 0.01) clock.set(to);
    else run.current = animate(clock, to, { duration, ease: "linear" });
  };
  const check = (v: number) => {
    if (v > ON && dir.current !== "in") {
      dir.current = "in";
      leaveOn.set(1);
      go(1);
    } else if (v < OFF && dir.current === "in") {
      dir.current = "out";
      leaveOn.set(0);
      go(0);
    }
    // left the section upward before the rewind finished: snap home so the slide-in starts clean
    if (v < 0 && clock.get() > 0) {
      run.current?.stop();
      clock.set(0);
    }
  };
  useMotionValueEvent(scene, "change", check);
  // landing straight on the final frame (a reload, the Contact link) still plays it
  useEffect(() => check(scene.get()), []); // eslint-disable-line react-hooks/exhaustive-deps
  useMotionValueEvent(clock, "change", (c) => setContactPlay(FROM + c * (TO - FROM)));
  useEffect(() => () => setContactPlay(0), []);

  const s = useTransform([scene, clock], ([v, c]: number[]) => (v < 0 ? v : c > 0 ? FROM + c * (TO - FROM) : Math.min(v, FROM)));
  return { s, leaveOn };
}

function ContactScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const scene = useScene(t);
  const { s, leaveOn } = useTimedScene(scene);
  return compact ? <ContactCompact s={s} leaveOn={leaveOn} /> : <ContactStage s={s} leaveOn={leaveOn} />;
}

export function ContactSequence() {
  return (
    <Section id="contact" className="bg-white">
      {(t) => (
        <div className="absolute inset-0 bg-white">
          <ContactScene t={t} />
        </div>
      )}
    </Section>
  );
}
