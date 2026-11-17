import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { useViewport, type SectionTimeline } from "../../lib/hooks";
import { useGlyphs } from "../../lib/glyphs";
import { useScene } from "../../lib/motion";
import { Section } from "./Stage";

/* ════════════════════════════════════════════════════════════════════
 * STATEMENT
 *
 * One sentence, set far too large to fit, read by scrolling: the line
 * travels right → left across a still, light page at the speed of the
 * scroll (not eased: it is being pulled, like a tape).
 *
 * Letters do not arrive already in line. At the right edge each one hangs
 * above or below the baseline and leans; as it is carried in, it swings
 * down onto the line and straightens. Past the settle line the sentence is
 * plain, kerned type, so what is being read is never the part that moves.
 *
 *  -0.3    the first words are already coming in while this page slides
 *          over Expertise (no blank page at the seam)
 *   0.9    the full stop reaches the right-hand margin; the end of the
 *          sentence holds until Selected Work slides over it
 *
 * Painted by hand rather than with one motion value per letter: a single
 * scroll listener moves the line and touches only the letters that are in
 * the arrival zone, and only when their value actually changed.
 * ════════════════════════════════════════════════════════════════════ */

const TEXT = "I build what you imagine: fast, scalable, and ready for real users.";
// two-tone like every other headline on the site: the claim in ink, the aside in grey
const WEAK: [number, number] = [TEXT.indexOf("what"), TEXT.indexOf(":") + 1];
const STRONG = "#2c2c2c";
const SOFT = "#aeaeae";
const TRACK = -0.03; // em

const TRAVEL = [-0.3, 0.9]; // scene progress over which the line crosses the page
const ENTER = 1.02; // a letter is fully out of line here (fraction of viewport width)…
const SETTLE = 0.56; // …and exactly on the baseline from here on
const LAND = 0.16; // last share of the travel, over which whatever is still out of line comes to rest

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Small deterministic PRNG: the same letters hang the same way on every load
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Statement({ t }: { t: SectionTimeline }) {
  const s = useScene(t);
  const reduce = useReducedMotion() ?? false;
  const { w: vw, sh } = useViewport();
  const { kern } = useGlyphs(TEXT, TRACK);
  const lineRef = useRef<HTMLParagraphElement>(null);

  const chars = useMemo(() => [...TEXT], []);
  // how far each letter starts off the baseline (em) and how far it leans (deg): a slow wave
  // through the sentence, so neighbours agree, plus a little of each letter's own
  const hang = useMemo(() => {
    const rnd = mulberry32(0x5eed);
    return chars.map((_, i) => ({
      y: Math.max(-0.95, Math.min(0.95, Math.sin(i * 0.85 + 0.6) * 0.5 + (rnd() - 0.5) * 0.9)),
      r: (rnd() - 0.5) * 58,
    }));
  }, [chars]);

  useEffect(() => {
    const line = lineRef.current;
    if (!line) return;
    const letters = [...line.children] as HTMLElement[];
    const last = new Float32Array(letters.length).fill(-1);
    let off: number[] = [];
    let width = 0;
    let view = 0;

    const paint = () => {
      const p = clamp01((s.get() - TRAVEL[0]) / (TRAVEL[1] - TRAVEL[0]));
      // from "first letter at the right edge" to "full stop at the right-hand margin"
      const x = view + (view * 0.9 - width - view) * p;
      line.style.transform = `translate3d(${x.toFixed(1)}px, -50%, 0)`;
      if (reduce) return;
      const enter = view * ENTER;
      const settle = view * SETTLE;
      // The line stops with its last words still inside the arrival zone, so they would hang
      // there for good. Over the final stretch the zone itself closes: everything lands as it stops.
      const landing = clamp01((1 - p) / LAND);
      const open = landing * landing * (3 - 2 * landing);
      for (let i = 0; i < letters.length; i++) {
        const u = clamp01((x + off[i] - settle) / (enter - settle)) * open;
        if (u === last[i]) continue;
        last[i] = u;
        // slow to leave the line, quick at the edge: the swing is felt as it lands
        const e = Math.pow(u, 1.7);
        letters[i].style.transform = u ? `translate3d(0, ${(hang[i].y * e).toFixed(3)}em, 0) rotate(${(hang[i].r * e).toFixed(2)}deg)` : "";
      }
    };

    const measure = () => {
      view = document.documentElement.clientWidth;
      off = letters.map((el) => el.offsetLeft);
      width = line.offsetWidth;
      last.fill(-1);
      paint();
    };

    measure();
    const stop = s.on("change", paint);
    // the web font swaps in after first paint and changes every offset
    document.fonts?.ready.then(measure);
    return stop;
    // vw / sh / kern are here so a resize or the kerning arriving re-measures the line
  }, [s, reduce, hang, vw, sh, kern]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#f9f9f9]">
      {/* centred in the *small* viewport, so a phone's URL bar never pushes it off-centre */}
      <div className="absolute inset-x-0 top-0 h-[100svh]">
        <p
          ref={lineRef}
          aria-label={TEXT}
          className="absolute left-0 top-1/2 m-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[clamp(56px,max(11vw,9svh),280px)] font-black leading-[1.2] will-change-transform"
          style={{ letterSpacing: `${TRACK}em`, transform: "translate3d(100vw, -50%, 0)" }}
        >
          {chars.map((ch, i) => (
            <span
              key={i}
              aria-hidden
              className="inline-block"
              style={{ color: i >= WEAK[0] && i < WEAK[1] ? SOFT : STRONG, marginLeft: kern[i] ? `${kern[i]}em` : undefined }}
            >
              {ch === " " ? " " : ch}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}

export function StatementSequence() {
  return (
    <Section id="statement" className="bg-[#f9f9f9]">
      {(t) => <Statement t={t} />}
    </Section>
  );
}
