import { motion, useTransform, MotionValue } from "motion/react";
import { useRef } from "react";
import { STAGE_H, STAGE_W, useIsCompact, useStageScale, useViewport, useSectionProgress } from "../../lib/hooks";
import { lerpKeys } from "../../lib/interp";
import imgPortrait from "/frame76.webp";

/* ════════════════════════════════════════════════════════════════════
 * WHO I AM
 *
 * 800vh of scroll drives one sticky frame. Every animated value here is a
 * `transform` or `opacity` — the portrait used to animate width / height /
 * top / left (layout) on a 2158×2639 image, the paragraphs animated `color`
 * and `top`, and the background animated `background-color`.
 *
 *   • portrait → one big layer moved with translate + scale
 *   • paragraphs → translateY + opacity (white-at-50% ≡ the old #808080)
 *   • white→black → a black layer that fades in/out
 * ════════════════════════════════════════════════════════════════════ */

const PORTRAIT_RATIO = 748 / 1024; // frame76.webp natural w/h

type P = MotionValue<number>;

/* ───────────────────────── Desktop: pixel-perfect 1920×1080 stage ───────────────────────── */

const PORTRAIT_BASE_W = 2158; // largest size → rasterised once, only ever scaled DOWN (stays crisp)
const PORTRAIT_BASE_H = 2639;

function WhoStage({ p }: { p: P }) {
  const scale = useStageScale("contain");

  const dark = useTransform(p, [0.38, 0.48, 0.94, 1.0], [0, 1, 1, 0]);

  // Title
  const whoX = useTransform(p, [0.0, 0.24, 0.34], [611.98, 611.98, -528]);
  const iamX = useTransform(p, [0.0, 0.24, 0.34], [940.12, 940.12, 2080]);
  const titleY = useTransform(p, [0.08, 0.18], [462, 262]);
  const titleOpacity = useTransform(p, [0.34, 0.38], [1, 0]);

  // Portrait: translate + uniform scale (width / 2158)
  const W = [342, 342, 508, 508, 2158, 2158, 576];
  const pk = [0.0, 0.24, 0.34, 0.38, 0.48, 0.94, 1.0];
  const portraitScale = useTransform(p, pk, W.map((w) => w / PORTRAIT_BASE_W));
  const portraitX = useTransform(p, pk, [789, 789, 706, 706, -118, -118, 792]);
  const portraitY = useTransform(
    p,
    [0.0, 0.08, 0.18, 0.24, 0.34, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88, 0.94, 1.0],
    [1080, 1080, 528, 528, 185, 185, -233, -233, -721, -1126, -1541, -1541, 186]
  );
  const portraitOpacity = useTransform(p, [0.08, 0.14], [0, 1]);

  // Paragraphs
  const detailsOpacity = useTransform(p, [0.0, 0.38, 0.48, 0.82, 0.88], [0, 0, 1, 1, 0]);
  const p1Y = useTransform(p, [0.48, 0.58, 0.68, 0.78], [327, 207, -563, -563]);
  const p2Y = useTransform(p, [0.48, 0.58, 0.68, 0.78, 0.88], [736, 676, -344, -444, -444]);
  const p3Y = useTransform(p, [0.48, 0.58, 0.68, 0.78, 0.88], [1067, 1067, 297, 197, 197]);
  const p4Y = useTransform(p, [0.48, 0.58, 0.68, 0.78, 0.88], [1476, 1476, 706, 606, 606]);
  const p1O = useTransform(p, [0.38, 0.48, 0.58, 0.62, 0.66], [0, 1, 1, 0.5, 0]);
  const p2O = useTransform(p, [0.48, 0.54, 0.58, 0.68, 0.72, 0.76], [0, 0.5, 1, 1, 0.5, 0]);
  const p3O = useTransform(p, [0.58, 0.64, 0.68, 0.78, 0.82, 0.86], [0, 0.5, 1, 1, 0.5, 0]);
  const p4O = useTransform(p, [0.68, 0.74, 0.78, 0.88, 0.92, 0.96], [0, 0.5, 1, 1, 0.5, 0]);

  const finalOpacity = useTransform(p, [0.88, 1.0], [0, 1]);

  const para = "font-['Satoshi',sans-serif] text-[40px] leading-[56px] tracking-tight text-[#fffff9]";

  return (
    <>
      {/* white → black */}
      <motion.div className="absolute inset-0 z-0 bg-[#030301]" style={{ opacity: dark }} />

      <div
        className="relative shrink-0 select-none"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "center center" }}
      >
        {/* Title */}
        <motion.div className="pointer-events-none absolute inset-0 z-20" style={{ opacity: titleOpacity }}>
          <motion.div
            className="absolute left-0 top-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[142.01px] font-black capitalize leading-[1.1] tracking-[-0.02em] text-[#2c2c2c]"
            style={{ x: whoX, y: titleY }}
          >
            Who
          </motion.div>
          <motion.div
            className="absolute left-0 top-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[142.01px] font-black capitalize leading-[1.1] tracking-[-0.02em] text-[#aeaeae]"
            style={{ x: iamX, y: titleY }}
          >
            I AM?
          </motion.div>
        </motion.div>

        {/* Portrait */}
        <motion.div
          className="absolute left-0 top-0 z-10 overflow-hidden"
          style={{
            width: PORTRAIT_BASE_W,
            height: PORTRAIT_BASE_H,
            x: portraitX,
            y: portraitY,
            scale: portraitScale,
            opacity: portraitOpacity,
            transformOrigin: "0 0",
            willChange: "transform, opacity",
          }}
        >
          <img src={imgPortrait} alt="Portrait" className="h-full w-full object-cover" draggable={false} decoding="async" />
        </motion.div>

        {/* Paragraphs */}
        <motion.div className="pointer-events-none absolute inset-0 z-30" style={{ opacity: detailsOpacity }}>
          <motion.p className={`absolute left-[1159px] top-0 w-[691px] ${para}`} style={{ y: p1Y, opacity: p1O }}>
            I'm Muhammad Usama a Google-Certified UX Designer with 4+ years of experience designing products, brands, and digital experiences that feel clear, useful, and actually human.
          </motion.p>
          <motion.p className={`absolute left-[114px] top-0 w-[813px] ${para}`} style={{ y: p2Y, opacity: p2O }}>
            Making complicated things feel ridiculously simple through thoughtful UX, product strategy, and visual systems built to reduce friction and create real impact.
          </motion.p>
          <motion.p className={`absolute left-[1159px] top-0 w-[597px] ${para}`} style={{ y: p3Y, opacity: p3O }}>
            Blending UX, product thinking, visual identity, and growth-focused design into experiences people instantly understand and actually remember.
          </motion.p>
          <motion.p className={`absolute left-[114px] top-0 w-[813px] ${para}`} style={{ y: p4Y, opacity: p4O }}>
            Good design isn't decoration — it's direction, shaping how people feel, interact, trust, and connect with a product from the very first click.
          </motion.p>
        </motion.div>

        {/* Closing frame — hands over to the hero copy */}
        <motion.div className="pointer-events-none absolute inset-0 z-40" style={{ opacity: finalOpacity }}>
          <div className="absolute left-[60px] top-[368px] w-max font-['Satoshi',sans-serif] text-[104px] font-black capitalize leading-[1.1] tracking-[-2.08px]">
            <div>
              <span className="text-[#fffff9]">Less </span>
              <span className="text-[#2c2c2c]">noise.</span>
            </div>
            <div>
              <span className="text-[#fffff9]">More </span>
              <span className="text-[#2c2c2c]">impact.</span>
            </div>
          </div>
          <div className="absolute left-[1400px] top-[218px] max-w-[460px] font-['Satoshi',sans-serif] text-[44px] leading-[1.2] text-[#fffff9] text-pretty">
            I Design products and brands that feel clear, human, and <span className="font-bold">hard to forget.</span>
          </div>
        </motion.div>
      </div>
    </>
  );
}

/* ───────────────────────── Compact: phones & portrait tablets ─────────────────────────
 * Same story, fluid layout. The portrait is a "window": a clipping box that is
 * resized with scale (transform) while the photo inside is counter-scaled, so
 * nothing ever triggers layout or a repaint of the image.
 */

type Box = { w: number; h: number; cy: number; r?: number };

function WhoCompact({ p }: { p: P }) {
  const { w: vw, h: vh } = useViewport();
  const vp = useRef({ vw, vh });
  vp.current = { vw, vh };

  const dark = useTransform(p, [0.38, 0.48, 0.94, 1.0], [0, 1, 1, 0]);

  // Title: stacked, centred, rises as the portrait arrives, then splits out sideways
  const titleY = useTransform(p, [0.08, 0.18], ["0vh", "-25vh"]);
  const whoX = useTransform(p, [0.24, 0.34], ["0vw", "-120vw"]);
  const iamX = useTransform(p, [0.24, 0.34], ["0vw", "120vw"]);
  const titleOpacity = useTransform(p, [0.34, 0.38], [1, 0]);

  // Portrait window keyframes (px, derived from the live viewport)
  const keys = [0.0, 0.08, 0.18, 0.24, 0.34, 0.38, 0.48, 0.88, 0.94, 1.0];
  const boxes = (): Box[] => {
    const { vw, vh } = vp.current;
    const sm = vw * 0.56;
    const md = vw * 0.8;
    const fin = vw * 0.62;
    return [
      { w: sm, h: sm / PORTRAIT_RATIO, cy: vh + (sm / PORTRAIT_RATIO) / 2 },
      { w: sm, h: sm / PORTRAIT_RATIO, cy: vh + (sm / PORTRAIT_RATIO) / 2 },
      { w: sm, h: sm / PORTRAIT_RATIO, cy: vh * 0.63 },
      { w: sm, h: sm / PORTRAIT_RATIO, cy: vh * 0.63 },
      { w: md, h: md / PORTRAIT_RATIO, cy: vh * 0.56 },
      { w: md, h: md / PORTRAIT_RATIO, cy: vh * 0.56 },
      { w: vw, h: vh, cy: vh / 2, r: 1 },
      { w: vw, h: vh, cy: vh / 2, r: 1.1 },
      { w: vw, h: vh, cy: vh / 2, r: 1.1 },
      { w: fin, h: fin / PORTRAIT_RATIO, cy: vh * 0.3 },
    ];
  };
  const pick = (v: number, f: (b: Box) => number) => lerpKeys(v, keys, boxes().map(f));
  const cover = (w: number, h: number) => Math.max(w / 748, h / 1024);

  const winSx = useTransform(p, (v) => Math.max(0.3, pick(v, (b) => b.w) / vp.current.vw));
  const winSy = useTransform(p, (v) => Math.max(0.3, pick(v, (b) => b.h) / vp.current.vh));
  const winY = useTransform(p, (v) => pick(v, (b) => b.cy) - vp.current.vh / 2);
  const counterX = useTransform(winSx, (s) => 1 / s);
  const counterY = useTransform(winSy, (s) => 1 / s);
  const photoScale = useTransform(p, (v) => {
    const { vw, vh } = vp.current;
    const full = cover(vw, vh);
    return pick(v, (b) => b.r ?? cover(b.w, b.h) / full);
  });
  const winOpacity = useTransform(p, [0.06, 0.12], [0, 1]);
  const shade = useTransform(p, [0.48, 0.56, 0.86, 0.94], [0, 0.55, 0.55, 0]);

  // Paragraphs: one at a time, lifted + faded
  const paras = [
    "I'm Muhammad Usama a Google-Certified UX Designer with 4+ years of experience designing products, brands, and digital experiences that feel clear, useful, and actually human.",
    "Making complicated things feel ridiculously simple through thoughtful UX, product strategy, and visual systems built to reduce friction and create real impact.",
    "Blending UX, product thinking, visual identity, and growth-focused design into experiences people instantly understand and actually remember.",
    "Good design isn't decoration — it's direction, shaping how people feel, interact, trust, and connect with a product from the very first click.",
  ];
  const finalOpacity = useTransform(p, [0.9, 1.0], [0, 1]);

  const photoBaseW = `max(100vw, calc(100vh * ${PORTRAIT_RATIO}))`;

  return (
    <>
      <motion.div className="absolute inset-0 z-0 bg-[#030301]" style={{ opacity: dark }} />

      {/* Title */}
      <motion.div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center font-['Satoshi',sans-serif] text-[clamp(76px,27vw,200px)] font-black capitalize leading-[1.02] tracking-[-0.03em]"
        style={{ y: titleY, opacity: titleOpacity }}
      >
        <motion.span className="block text-[#2c2c2c]" style={{ x: whoX }}>Who</motion.span>
        <motion.span className="block text-[#aeaeae]" style={{ x: iamX }}>I AM?</motion.span>
      </motion.div>

      {/* Portrait window */}
      <motion.div className="absolute inset-0 z-10" style={{ opacity: winOpacity }}>
        <motion.div
          className="absolute inset-0 overflow-hidden"
          style={{ scaleX: winSx, scaleY: winSy, y: winY, willChange: "transform" }}
        >
          <motion.div className="absolute inset-0" style={{ scaleX: counterX, scaleY: counterY }}>
            {/* absolute + translate centring: a grid/flex "center" would fall back to start-alignment when the photo overflows */}
            <motion.img
              src={imgPortrait}
              alt="Portrait"
              draggable={false}
              decoding="async"
              className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
              style={{ width: photoBaseW, height: "auto", scale: photoScale, willChange: "transform" }}
            />
          </motion.div>
          <motion.div className="absolute inset-0 bg-black" style={{ opacity: shade }} />
        </motion.div>
      </motion.div>

      {/* Paragraphs */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-[clamp(22px,7vw,64px)] pb-[14svh]">
        <div className="mx-auto grid max-w-[640px]">
          {paras.map((t, i) => (
            <Para key={i} p={p} start={0.46 + i * 0.1} text={t} />
          ))}
        </div>
      </div>

      {/* Closing */}
      <motion.div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-40 px-[clamp(22px,7vw,64px)] pb-[9svh] font-['Satoshi',sans-serif] text-[#fffff9]"
        style={{ opacity: finalOpacity }}
      >
        <div className="text-[clamp(40px,11.5vw,96px)] font-black capitalize leading-[1.08] tracking-[-0.04em]">
          <div>Less <span className="text-white/45">noise.</span></div>
          <div>More <span className="text-white/45">impact.</span></div>
        </div>
        <p className="mt-4 max-w-[30ch] text-[clamp(17px,4.4vw,28px)] leading-[1.25] tracking-tight">
          I Design products and brands that feel clear, human, and <span className="font-bold">hard to forget.</span>
        </p>
      </motion.div>
    </>
  );
}

function Para({ p, start, text }: { p: P; start: number; text: string }) {
  const keys = [start, start + 0.04, start + 0.12, start + 0.16];
  const opacity = useTransform(p, keys, [0, 1, 1, 0]);
  const y = useTransform(p, keys, [28, 0, 0, -28]);
  return (
    <motion.p
      className="col-start-1 row-start-1 font-['Satoshi',sans-serif] text-[clamp(21px,5.6vw,34px)] leading-[1.28] tracking-tight text-[#fffff9] text-pretty"
      style={{ opacity, y }}
    >
      {text}
    </motion.p>
  );
}

export function WhoSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const compact = useIsCompact();
  const scrollYProgress = useSectionProgress(containerRef, "full");

  return (
    <div ref={containerRef} className="relative h-[800vh]">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-[#f9f9f9]">
        {compact ? <WhoCompact p={scrollYProgress} /> : <WhoStage p={scrollYProgress} />}
      </div>
    </div>
  );
}
