import { motion, useTransform, cubicBezier, MotionValue } from "motion/react";
import { useRef } from "react";
import { STAGE_H, STAGE_W, useIsCompact, useStageScale, useSectionProgress } from "../../lib/hooks";
import { useKeyed } from "../../lib/interp";
import { figmaEase } from "../../lib/utils";
import imgProject1 from "figma:asset/a87e59cc7ec05396f0f1079d3c1da3a62bdbedd0.webp";
import imgProject2 from "figma:asset/12cf10e45690a6830056c6ac9bc0307186b6c1b3.webp";
import imgProject3 from "figma:asset/d55c1d4457396a957770c2d5963a4b4046ca9521.webp";
import imgProject4 from "figma:asset/ebf77fc580b09f4bb0a5b434aea87438d7e208b3.webp";

/* ════════════════════════════════════════════════════════════════════
 * SELECTED WORK
 *
 * Each card used to animate width, height, font-size, letter-spacing,
 * border-width, padding, gap and divider height — 11 layout properties × 4
 * cards, all re-evaluated every scroll frame, behind a spring that added
 * its own lag on top of Lenis' smoothing.
 *
 * Every one of those values scaled by the same 0.7009 factor, so a card is
 * now laid out once at its "active" size and shrunk with a single
 * `scale` — pixel-identical, zero layout work, and the scroll position
 * (already smoothed by Lenis) drives the motion directly.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const projects = [
  {
    number: "01",
    title: "Bytkey",
    tags: ["UX Design", "Finance Mobile App", "Notion Case Study"],
    image: imgProject1,
    overlay: "rgba(0,0,0,0.2)",
    link: "https://www.notion.so/awesomaa1/Bytekey-Fintech-App-1f044606a6a9803c9ac2cd76d2deb34b",
  },
  {
    number: "02",
    title: "Voxworks",
    tags: ["UX Design", "Real Estate Ai Powered Calling Agent", "Notion Case Study"],
    image: imgProject2,
    overlay: "rgba(0,0,0,0.3)",
    link: "https://app.notion.com/p/awesomaa1/Voxworks-AI-Calling-Dashboard-for-Real-Estate-21a44606a6a9809d9e44effb1b7c2488?pvs=23&assetsVersion=23.13.20260603.1354",
  },
  {
    number: "03",
    title: "Citea",
    tags: ["UX Design", "Small Business Management Dashboard", "Case Study"],
    image: imgProject3,
    overlay: "rgba(0,0,0,0.25)",
    link: "https://awesomaa1.notion.site/Citea-Small-Business-Management-19544606a6a980068bf9f7d0ac60d7b6",
  },
  {
    number: "04",
    title: "Mineral Mama",
    tags: ["Brand Identity", "Behance"],
    image: imgProject4,
    overlay: "rgba(0,0,0,0.33)",
    link: "https://www.behance.net/gallery/247909955/Mineral-Mama-Brand-Identity-Design",
  },
];

// Figma spec (1920×1080 canvas)
const ACTIVE_W = 1087.955;
const ACTIVE_H = 575;
const ACTIVE_Y = 368;
const SMALL_Y = 454;
const SMALL = 762.514 / ACTIVE_W; // 0.7009 — same ratio for height, type, borders, padding…
const SMALL_OPACITY = 0.69;
const R = 1920;
const C = 416;
const L = -451.28;
const FAR = -1614.02;
const OUT = -2400;
const S = SMALL;
const O = SMALL_OPACITY;

type Spec = { x: [number[], number[]]; s: [number[], number[]]; o: [number[], number[]]; t: number[] };

const SPECS: Spec[] = [
  { x: [[0.14, 0.22, 0.3, 0.38, 0.46, 0.54, 0.78, 0.86], [R, C, C, L, L, FAR, FAR, OUT]], s: [[0.14, 0.3, 0.38, 0.86], [1, 1, S, S]], o: [[0.14, 0.22, 0.3, 0.38, 0.78, 0.86], [0, 1, 1, O, O, 0]], t: [0.14, 0.22] },
  { x: [[0.3, 0.38, 0.46, 0.54, 0.62, 0.7, 0.78, 0.86], [R, C, C, L, L, FAR, FAR, OUT]], s: [[0.3, 0.46, 0.54, 0.86], [1, 1, S, S]], o: [[0.3, 0.38, 0.46, 0.54, 0.78, 0.86], [0, 1, 1, O, O, 0]], t: [0.3, 0.38] },
  { x: [[0.46, 0.54, 0.62, 0.7, 0.78, 0.86, 0.94], [R, C, C, L, L, FAR, OUT]], s: [[0.46, 0.62, 0.7, 0.94], [1, 1, S, S]], o: [[0.46, 0.54, 0.62, 0.7, 0.86, 0.94], [0, 1, 1, O, O, 0]], t: [0.46, 0.54] },
  { x: [[0.62, 0.7, 0.78, 0.86, 0.94], [R, C, C, L, FAR]], s: [[0.62, 0.78, 0.86, 0.94], [1, 1, S, S]], o: [[0.62, 0.7, 0.78, 0.86, 0.94], [0, 1, 1, O, 0]], t: [0.62, 0.7] },
];

const FE = cubicBezier(0.65, 0.03, 0.33, 0.97);
const eases = (keys: number[]) => keys.slice(1).map(() => FE);

/* ───────────────────────── Card content ───────────────────────── */

type Dim = {
  pad: number;
  titleH: number;
  titleSize: string;
  titleTrack: string;
  numSize: number;
  tagSize: number;
  border: number;
  padX: number;
  padY: number;
  gap: number;
  divider: number;
  numLeft: number;
  titleLeft: number;
};

const DESKTOP: Dim = {
  pad: 35.351, titleH: 120.087, titleSize: "72px", titleTrack: "-2.691px", numSize: 14,
  tagSize: 16, border: 0.721, padX: 62.045, padY: 11.543, gap: 20.922, divider: 18.758,
  numLeft: 15, titleLeft: 45,
};
const COMPACT: Dim = {
  pad: 16, titleH: 74, titleSize: "clamp(30px,9.4vw,50px)", titleTrack: "-0.04em", numSize: 11,
  tagSize: 12, border: 1, padX: 14, padY: 11, gap: 12, divider: 14,
  numLeft: 2, titleLeft: 34,
};

function CardBody({ project, textOpacity, imgX, d }: { project: (typeof projects)[0]; textOpacity: P; imgX: P; d: Dim }) {
  return (
    <>
      <div className="absolute inset-0 overflow-hidden">
        {/* the cover image drifts slightly against the card for a parallax feel */}
        <motion.img
          src={project.image}
          alt={project.title}
          className="absolute left-[-8%] top-0 h-full w-[116%] max-w-none object-cover"
          style={{ x: imgX }}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
        <div className="absolute inset-0" style={{ backgroundColor: project.overlay }} />
      </div>

      <div className="absolute bottom-0 left-0 flex w-full flex-col justify-end" style={{ padding: d.pad }}>
        <motion.div
          className="relative flex items-center"
          style={{
            borderTop: `${d.border}px solid #8b8b8b`,
            borderBottom: `${d.border}px solid #8b8b8b`,
            height: d.titleH,
            opacity: textOpacity,
          }}
        >
          <span className="absolute font-['Satoshi',sans-serif] font-normal text-white" style={{ fontSize: d.numSize, left: d.numLeft }}>
            ({project.number})
          </span>
          <h3
            className="whitespace-nowrap font-['Satoshi',sans-serif] font-bold leading-[1] text-white"
            style={{ fontSize: d.titleSize, letterSpacing: d.titleTrack, marginLeft: d.titleLeft }}
          >
            {project.title}
          </h3>
        </motion.div>

        <motion.div
          className="flex flex-wrap items-center font-['Satoshi',sans-serif] font-medium text-white"
          style={{
            borderBottom: `${d.border}px solid #8b8b8b`,
            padding: `${d.padY}px ${d.padX}px`,
            columnGap: d.gap,
            rowGap: d.gap / 2,
            fontSize: d.tagSize,
            opacity: textOpacity,
          }}
        >
          {project.tags.map((tag, i) => (
            <span key={tag} className="flex items-center" style={{ gap: d.gap }}>
              {i > 0 && <span className="bg-white/50" style={{ width: 1, height: d.divider }} />}
              <span>{tag}</span>
            </span>
          ))}
        </motion.div>
      </div>
    </>
  );
}

/* ───────────────────────── Desktop stage ───────────────────────── */

function DesktopCard({ project, spec, p }: { project: (typeof projects)[0]; spec: Spec; p: P }) {
  const x = useTransform(p, spec.x[0], spec.x[1], { ease: eases(spec.x[0]) });
  const scale = useTransform(p, spec.s[0], spec.s[1], { ease: eases(spec.s[0]) });
  const y = useTransform(p, spec.s[0].slice(0, 3), [ACTIVE_Y, ACTIVE_Y, SMALL_Y], { ease: [FE, FE] });
  const opacity = useTransform(p, spec.o[0], spec.o[1], { ease: eases(spec.o[0]) });
  const textOpacity = useTransform(p, spec.t, [0, 1], { ease: FE });
  const imgX = useTransform(x, [R, C, FAR, OUT], [-100, 0, 100, 150], { ease: FE });

  return (
    <motion.a
      href={project.link}
      target="_blank"
      rel="noopener noreferrer"
      className="absolute left-0 top-0 block cursor-pointer overflow-clip"
      style={{ x, y, scale, opacity, width: ACTIVE_W, height: ACTIVE_H, transformOrigin: "0 0", willChange: "transform, opacity" }}
    >
      <CardBody project={project} textOpacity={textOpacity} imgX={imgX} d={DESKTOP} />
    </motion.a>
  );
}

function WorkStage({ p }: { p: P }) {
  const scale = useStageScale("cover");

  const dark1 = useTransform(p, [0, 0.05], [0, 1], { ease: FE });
  const dark2 = useTransform(p, [0.05, 0.1], [0, 1], { ease: FE });
  const selectedColor = useTransform(p, [0, 0.05], ["#2C2C2C", "#AEAEAE"], { ease: FE });
  const titleY = useTransform(p, [0.05, 0.1], [486, 142.7], { ease: FE });
  const titleScale = useTransform(p, [0.05, 0.1], [1, 96 / 132], { ease: FE });
  const titleOpacity = useTransform(p, [0.98, 1.0], [1, 0], { ease: FE });

  return (
    <>
      {/* background layers sit *under* the stage (a transformed stage is its own stacking context) */}
      <motion.div className="absolute inset-0 bg-[#0c0c0c]" style={{ opacity: dark1 }} />
      <motion.div className="absolute inset-0 bg-[#030301]" style={{ opacity: dark2 }} />
      <div
        className="relative shrink-0 select-none"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "center center" }}
      >
        <motion.div
          className="pointer-events-none absolute left-0 top-0 z-20 flex w-full justify-center"
          style={{ y: titleY, opacity: titleOpacity }}
        >
          <motion.div
            className="flex gap-[46px] whitespace-nowrap font-['Satoshi',sans-serif] text-[132px] font-black capitalize leading-[1.1] tracking-[-0.02em]"
            style={{ scale: titleScale, transformOrigin: "50% 0" }}
          >
            <motion.span style={{ color: selectedColor }}>Selected</motion.span>
            <span className="text-[#aeaeae]">Work</span>
          </motion.div>
        </motion.div>

        <div className="absolute inset-0 z-30">
          {projects.map((pr, i) => (
            <DesktopCard key={pr.number} project={pr} spec={SPECS[i]} p={p} />
          ))}
        </div>
      </div>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait) ───────────────────────── */

const cardDims = (vw: number, vh: number) => {
  const ch = Math.min(vw * 1.08, vh * 0.58);
  const cw = Math.min(vw * 0.84, ch * 0.78);
  return { cw, ch };
};

function CompactCard({ project, spec, p }: { project: (typeof projects)[0]; spec: Spec; p: P }) {
  const keys = spec.x[0];
  // desktop slots → card slots: right-off, centre, centre, left, left, far, far, out
  const slot = (vw: number, vh: number) => {
    const { cw } = cardDims(vw, vh);
    const map = new Map<number, number>([
      [R, vw + 8],
      [C, (vw - cw) / 2],
      [L, vw * 0.05 - cw * S],
      [FAR, -cw * S - vw * 0.25],
      [OUT, -cw - vw * 0.3],
    ]);
    return spec.x[1].map((v) => map.get(v) ?? 0);
  };
  const x = useKeyed(p, keys, slot, figmaEase);
  const scale = useTransform(p, spec.s[0], spec.s[1], { ease: eases(spec.s[0]) });
  const opacity = useTransform(p, spec.o[0], spec.o[1], { ease: eases(spec.o[0]) });
  const textOpacity = useTransform(p, spec.t, [0, 1], { ease: FE });
  const imgX = useTransform(x, (v) => {
    const { cw } = cardDims(window.innerWidth, window.innerHeight);
    const centre = (window.innerWidth - cw) / 2;
    const lim = cw * 0.07;
    return Math.max(-lim, Math.min(lim, -(v - centre) * 0.08));
  });

  return (
    <motion.a
      href={project.link}
      target="_blank"
      rel="noopener noreferrer"
      className="absolute left-0 top-1/2 block -translate-y-1/2 cursor-pointer overflow-clip rounded-[10px]"
      style={{
        x,
        scale,
        opacity,
        width: "min(84vw, calc(min(108vw, 58vh) * 0.78))",
        height: "min(108vw, 58vh)",
        transformOrigin: "0 50%",
        willChange: "transform, opacity",
      }}
    >
      <CardBody project={project} textOpacity={textOpacity} imgX={imgX} d={COMPACT} />
    </motion.a>
  );
}

function WorkCompact({ p }: { p: P }) {
  const dark1 = useTransform(p, [0, 0.05], [0, 1], { ease: FE });
  const dark2 = useTransform(p, [0.05, 0.1], [0, 1], { ease: FE });
  const selectedColor = useTransform(p, [0, 0.05], ["#2C2C2C", "#AEAEAE"], { ease: FE });
  const titleScale = useTransform(p, [0.05, 0.1], [1, 0.72], { ease: FE });
  const titleY = useKeyed(p, [0.05, 0.1], (_w, h) => [h * 0.42, Math.max(88, h * 0.12)], figmaEase);
  const titleOpacity = useTransform(p, [0.98, 1.0], [1, 0], { ease: FE });

  return (
    <>
      <motion.div className="absolute inset-0 z-[1] bg-[#0c0c0c]" style={{ opacity: dark1 }} />
      <motion.div className="absolute inset-0 z-[2] bg-[#030301]" style={{ opacity: dark2 }} />

      <motion.div
        className="pointer-events-none absolute left-0 top-0 z-20 flex w-full justify-center"
        style={{ y: titleY, opacity: titleOpacity }}
      >
        <motion.div
          className="flex gap-[0.3em] whitespace-nowrap font-['Satoshi',sans-serif] text-[11.5vw] font-black capitalize leading-[1.1] tracking-[-0.03em]"
          style={{ scale: titleScale, transformOrigin: "50% 0" }}
        >
          <motion.span style={{ color: selectedColor }}>Selected</motion.span>
          <span className="text-[#aeaeae]">Work</span>
        </motion.div>
      </motion.div>

      <div className="absolute inset-0 z-30">
        {projects.map((pr, i) => (
          <CompactCard key={pr.number} project={pr} spec={SPECS[i]} p={p} />
        ))}
      </div>
    </>
  );
}

export function WorkSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const compact = useIsCompact();
  const scrollYProgress = useSectionProgress(containerRef, "pinned");

  return (
    <div ref={containerRef} className="relative h-[1200vh] bg-[#f9f9f9]">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-[#f9f9f9]">
        {compact ? <WorkCompact p={scrollYProgress} /> : <WorkStage p={scrollYProgress} />}
      </div>
    </div>
  );
}
