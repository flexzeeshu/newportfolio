import { motion, useTransform, MotionValue } from "motion/react";
import { useRef } from "react";
import { STAGE_H, STAGE_W, useIsCompact, useStageScale, useSectionProgress } from "../../lib/hooks";
import imgProduct from "../../assets/c314dff86913a468ac7cecdb702b315300774c94.webp";
import imgUx from "../../assets/1f3e386a526d23fc84625a112358fd435c6e91b4.webp";
import imgBrand from "../../assets/ebf77fc580b09f4bb0a5b434aea87438d7e208b3.webp";
import imgGrow from "../../assets/08fc2c4c6e1503541f2242105753c9f936ba26d4.webp";

/* ════════════════════════════════════════════════════════════════════
 * EXPERTISE
 *
 * Before: font-size, letter-spacing, font-weight, left, top and `color`
 * were all scroll-driven (layout + paint on every frame) and a
 * setState toggled `display` mid-scroll.
 * Now: the headline is scaled with `transform` (font-size and tracking are
 * proportional in the design, so scaling is pixel-identical apart from the
 * weight swap, which is dropped), positions are translates, and the active
 * skill is highlighted with opacity.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const SKILLS = ["Product design", "UX Strategy", "Brand & Visual Identity", "Growth-Focused Design"];
const IMAGES = [
  { src: imgProduct, alt: "Product Design" },
  { src: imgUx, alt: "UX Strategy" },
  { src: imgBrand, alt: "Brand & Visual Identity" },
  { src: imgGrow, alt: "Growth-Focused Design" },
];
const COPY = [
  "Making products feel intuitive before they need explaining.",
  "Fixing friction, confusion, and “what the hell am I supposed to click?”",
  "Visual systems with personality, presence, and something worth remembering.",
  "Design decisions built to grab attention, shape behavior, and actually move things forward.",
];

const DIM = 0.686; // #aeaeae on near-black ≈ white @ 68.6%

/** active skill → opacity (replaces the old #aeaeae → #fff color tween) */
function useSkillOpacities(p: P) {
  const a = [DIM, 1, 1, DIM];
  const s1 = useTransform(p, [0.35, 0.45, 0.53, 0.58], a);
  const s2 = useTransform(p, [0.53, 0.58, 0.62, 0.67], a);
  const s3 = useTransform(p, [0.67, 0.72, 0.78, 0.83], a);
  const s4 = useTransform(p, [0.8, 0.85, 1.0], [DIM, 1, 1]);
  return [s1, s2, s3, s4];
}

const SKILL_CLASS =
  "capitalize font-['Satoshi',sans-serif] font-bold leading-[1.1] whitespace-nowrap text-white";

/* ───────────────────────── Desktop stage ───────────────────────── */

function ExpertiseStage({ p }: { p: P }) {
  const scale = useStageScale("contain");
  const skillOpacity = useSkillOpacities(p);

  const dark = useTransform(p, [0.15, 0.25], [0, 1]);

  // Headline — one scale from 132px → 48px (0.3636), positions are translates
  const titleScale = useTransform(p, [0.25, 0.35], [1, 48 / 132]);
  const leftX = useTransform(p, [0.0, 0.15, 0.25, 0.35], [-153, 1067, 1067, 1278]);
  const rightX = useTransform(p, [0.0, 0.15, 0.25, 0.35], [2071, 1090, 1090, 1295]);
  const leftY = useTransform(p, [0.15, 0.25, 0.35], [462, 462, 378]);
  const rightY = useTransform(p, [0.15, 0.25, 0.35], [467, 467, 383]);
  const leftColor = useTransform(p, [0.15, 0.25], ["#2c2c2c", "#aeaeae"]);

  const skillsY = useTransform(p, [0.25, 0.35], [1191, 466]);

  const contentOpacity = useTransform(p, [0.0, 0.35, 0.45], [0, 0, 1]);
  const filmY = useTransform(p, [0.0, 0.35, 0.5, 0.6, 0.7, 0.85], [0, 0, 0, -417, -834, -1251]);
  const copyY = useTransform(p, [0.0, 0.35, 0.5, 0.6, 0.7, 0.85], [72, 72, 0, -96, -192, -288]);

  const title =
    "absolute left-0 top-0 capitalize font-['Satoshi',sans-serif] font-black text-[132px] leading-[1.1] tracking-[-0.02em] whitespace-nowrap";

  return (
    <>
      <motion.div className="absolute inset-0 z-0 bg-[#0c0c0c]" style={{ opacity: dark }} />
      <div
        className="relative shrink-0 select-none overflow-hidden"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "center center" }}
      >
        {/* Headline */}
        <div className="pointer-events-none absolute inset-0 z-20">
          <motion.p
            className={`${title} -translate-x-full text-right`}
            style={{ x: leftX, y: leftY, scale: titleScale, color: leftColor, transformOrigin: "100% 0" }}
          >
            The stuff I'm
          </motion.p>
          <motion.p
            className={`${title} text-[#aeaeae]`}
            style={{ x: rightX, y: rightY, scale: titleScale, transformOrigin: "0 0" }}
          >
            good at.
          </motion.p>
        </div>

        {/* Skills */}
        <motion.div className="absolute left-[1005.98px] top-0 z-20 flex flex-col gap-5" style={{ y: skillsY }}>
          {SKILLS.map((s, i) => (
            <motion.p key={s} className={`${SKILL_CLASS} text-[64px] tracking-[-1.28px]`} style={{ opacity: skillOpacity[i] }}>
              {s}
            </motion.p>
          ))}
        </motion.div>

        {/* Image filmstrip + copy */}
        <motion.div className="absolute left-[247px] top-[407px] z-20 w-[593px]" style={{ opacity: contentOpacity }}>
          <div className="relative h-[417px] w-[593px] overflow-hidden rounded-lg">
            <motion.div className="absolute left-0 top-0 flex w-[593px] flex-col" style={{ y: filmY, willChange: "transform" }}>
              {IMAGES.map((im) => (
                <div key={im.alt} className="relative h-[417px] w-[593px] shrink-0 bg-[#d9d9d9]">
                  <img src={im.src} alt={im.alt} className="absolute inset-0 h-full w-full object-cover" decoding="async" draggable={false} />
                </div>
              ))}
            </motion.div>
          </div>
          <div className="relative mt-[28px] h-[70px] w-[593px] overflow-hidden font-['Satoshi',sans-serif] text-[32px] capitalize leading-[1.1] tracking-[-0.64px] text-white">
            <motion.div className="absolute left-0 top-0 w-[593px]" style={{ y: copyY }}>
              {COPY.map((c, i) => (
                <p key={i} className="absolute left-0 w-[593px]" style={{ top: i * 96 }}>
                  {c}
                </p>
              ))}
            </motion.div>
          </div>
        </motion.div>
      </div>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait) ───────────────────────── */

function CopyLine({ p, i }: { p: P; i: number }) {
  // crossfade windows matching the desktop carousel hand-offs (0.6 / 0.7 / 0.85)
  const w = [
    [0.4, 0.5, 0.56, 0.6],
    [0.56, 0.62, 0.66, 0.7],
    [0.66, 0.72, 0.8, 0.85],
    [0.8, 0.88, 0.99, 1.0],
  ][i];
  const opacity = useTransform(p, w, i === 3 ? [0, 1, 1, 1] : [0, 1, 1, 0]);
  const y = useTransform(p, w, i === 3 ? [18, 0, 0, 0] : [18, 0, 0, -18]);
  return (
    <motion.p
      className="col-start-1 row-start-1 font-['Satoshi',sans-serif] text-[clamp(16px,4.4vw,24px)] capitalize leading-[1.2] tracking-[-0.01em] text-white/90"
      style={{ opacity, y }}
    >
      {COPY[i]}
    </motion.p>
  );
}

function ExpertiseCompact({ p }: { p: P }) {
  const skillOpacity = useSkillOpacities(p);
  const dark = useTransform(p, [0.15, 0.25], [0, 1]);

  const lx = useTransform(p, [0.0, 0.15], ["-110vw", "0vw"]);
  const rx = useTransform(p, [0.0, 0.15], ["110vw", "0vw"]);
  const titleScale = useTransform(p, [0.25, 0.35], [1, 0.46]);
  const titleY = useTransform(p, [0.25, 0.35], ["0vh", "-36vh"]);
  const leftColor = useTransform(p, [0.15, 0.25], ["#2c2c2c", "#aeaeae"]);

  const bodyOpacity = useTransform(p, [0.3, 0.38], [0, 1]);
  const bodyY = useTransform(p, [0.25, 0.35], ["14vh", "0vh"]);
  const filmY = useTransform(p, [0.0, 0.35, 0.5, 0.6, 0.7, 0.85], ["0%", "0%", "0%", "-25%", "-50%", "-75%"]);

  return (
    <>
      <motion.div className="absolute inset-0 z-0 bg-[#0c0c0c]" style={{ opacity: dark }} />

      {/* Headline */}
      <motion.div
        className="pointer-events-none absolute inset-x-0 top-1/2 z-20 -translate-y-1/2 px-[clamp(22px,7vw,64px)]"
        style={{ y: titleY, scale: titleScale, transformOrigin: "0% 50%" }}
      >
        <div className="font-['Satoshi',sans-serif] text-[clamp(46px,13vw,120px)] font-black capitalize leading-[1.08] tracking-[-0.03em]">
          <motion.p className="whitespace-nowrap" style={{ x: lx, color: leftColor }}>The stuff I'm</motion.p>
          <motion.p className="whitespace-nowrap text-[#aeaeae]" style={{ x: rx }}>good at.</motion.p>
        </div>
      </motion.div>

      {/* Body: image → skills → one-liner */}
      <motion.div
        className="absolute inset-x-0 top-[21svh] z-20 mx-auto flex max-w-[620px] flex-col gap-[clamp(14px,3.2svh,28px)] px-[clamp(22px,7vw,64px)]"
        style={{ opacity: bodyOpacity, y: bodyY }}
      >
        <div className="relative aspect-[593/417] max-h-[31svh] w-full overflow-hidden rounded-lg bg-[#d9d9d9]">
          <motion.div className="absolute inset-x-0 top-0 h-[400%] w-full" style={{ y: filmY, willChange: "transform" }}>
            {IMAGES.map((im) => (
              <img key={im.alt} src={im.src} alt={im.alt} className="block h-1/4 w-full object-cover" decoding="async" draggable={false} />
            ))}
          </motion.div>
        </div>

        <div className="flex flex-col gap-[0.35em] font-['Satoshi',sans-serif] text-[clamp(22px,min(7.6vw,4.6svh),48px)] font-bold capitalize leading-[1.08] tracking-[-0.02em] text-white">
          {SKILLS.map((s, i) => (
            <motion.p key={s} style={{ opacity: skillOpacity[i] }}>
              {s}
            </motion.p>
          ))}
        </div>

        <div className="grid min-h-[4.8em]">
          {COPY.map((_, i) => (
            <CopyLine key={i} p={p} i={i} />
          ))}
        </div>
      </motion.div>
    </>
  );
}

export function ExpertiseSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const compact = useIsCompact();
  const scrollYProgress = useSectionProgress(containerRef, "full");

  return (
    <div ref={containerRef} className="relative h-[600vh] bg-[#f9f9f9]">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-[#f9f9f9]">
        {compact ? <ExpertiseCompact p={scrollYProgress} /> : <ExpertiseStage p={scrollYProgress} />}
      </div>
    </div>
  );
}
