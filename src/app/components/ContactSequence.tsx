import { motion, useTransform, cubicBezier, MotionValue } from "motion/react";
import { useRef } from "react";
import { STAGE_H, STAGE_W, useIsCompact, useStageScale, useSectionProgress } from "../../lib/hooks";
import { useKeyed } from "../../lib/interp";
import { useViewport } from "../../lib/hooks";
import { figmaEase } from "../../lib/utils";
import imgDesigner from "../../assets/767f8eb5ad21dcd3059a1544a2e4ba740673cd7b.webp";

/* ════════════════════════════════════════════════════════════════════
 * CONTACT
 *
 * The photo shrinks from full-bleed to a centred card. It used to animate
 * width / height / left / top and the whole section's background-color, behind
 * a spring. Now: a "window" scaled with transform (the photo inside is
 * counter-scaled so it never stretches), a white layer fading in for the
 * background, and Lenis' own smoothing as the only smoothing.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const FE = cubicBezier(0.65, 0.03, 0.33, 0.97);
const IMG_W = 2400; // optimized photo, natural size
const IMG_H = 1340;
const cover = (w: number, h: number) => Math.max(w / IMG_W, h / IMG_H);

const SOCIALS = [
  { name: "Ig", url: "https://www.instagram.com/awesomaa1" },
  { name: "In", url: "https://www.linkedin.com/in/awesomaa1/" },
  { name: "Be", url: "https://www.behance.net/awesomaa1" },
];

function FooterNav({ className }: { className?: string }) {
  const go = (section: string) => window.dispatchEvent(new CustomEvent("portfolio:navigate", { detail: section }));
  return (
    <nav aria-label="Footer" className={className}>
      {[
        ["Index", "index"],
        ["About", "about"],
        ["Work", "work"],
        ["Contact", "contact"],
      ].map(([label, id]) => (
        <button key={id} type="button" onClick={() => go(id)} className="text-[#2c2c2c] transition-opacity duration-200 hover:opacity-60">
          {label}
        </button>
      ))}
    </nav>
  );
}

/* ───────────────────────── Desktop stage ───────────────────────── */

function ContactStage({ p }: { p: P }) {
  const scale = useStageScale("cover");

  const white = useTransform(p, [0.25, 0.55], [0, 1], { ease: FE });
  // 1938×1082 → 494×561, always centred on the canvas
  const winSx = useTransform(p, [0.25, 0.55], [1, 494 / 1938], { ease: FE });
  const winSy = useTransform(p, [0.25, 0.55], [1, 561 / 1082], { ease: FE });
  const counterX = useTransform(winSx, (s) => 1 / s);
  const counterY = useTransform(winSy, (s) => 1 / s);
  // photo's own cover-fit change between the two box shapes
  const full = cover(1938, 1082);
  const photoScale = useTransform(p, [0.25, 0.55], [1, cover(494, 561) / full], { ease: FE });
  const shade = useTransform(p, [0.45, 0.6], [0.15, 0], { ease: FE });

  const introOpacity = useTransform(p, [0.02, 0.25, 0.4], [0, 1, 0], { ease: FE });
  const finalOpacity = useTransform(p, [0.55, 0.88], [0, 1], { ease: FE });
  const finalY = useTransform(p, [0.55, 0.88], [40, 0], { ease: FE });

  const intro =
    "flex-1 font-['Satoshi',sans-serif] text-[118.172px] font-black capitalize leading-[1.1] tracking-[-2.363px] text-[#D6D6D3]";

  return (
    <>
      <motion.div className="absolute inset-0 z-0 bg-white" style={{ opacity: white }} />
      <div
        className="relative shrink-0 select-none overflow-hidden"
        style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})`, transformOrigin: "center center" }}
      >
        {/* Photo window */}
        <motion.div
          className="absolute left-[-9px] top-[-1px] overflow-hidden"
          style={{ width: 1938, height: 1082, scaleX: winSx, scaleY: winSy, willChange: "transform" }}
        >
          <motion.div className="absolute inset-0" style={{ scaleX: counterX, scaleY: counterY }}>
            <motion.img
              src={imgDesigner}
              alt="Designer"
              className="h-full w-full object-cover"
              style={{ scale: photoScale }}
              decoding="async"
              draggable={false}
            />
          </motion.div>
          <motion.div className="absolute inset-0 bg-black" style={{ opacity: shade }} />
        </motion.div>

        {/* Intro line */}
        <motion.div
          className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-between px-[96px]"
          style={{ opacity: introOpacity }}
        >
          <div className={intro}>your go to</div>
          <div className={`${intro} text-right`}>designer</div>
        </motion.div>

        {/* Final frame */}
        <motion.div className="pointer-events-none absolute inset-0 z-20" style={{ opacity: finalOpacity, y: finalY }}>
          <div className="pointer-events-auto absolute left-[330px] top-[420px] flex w-[351px] flex-col items-start">
            <div className="mb-[40px] font-['Satoshi',sans-serif] text-[80px] font-black capitalize leading-[84%] tracking-[-1.6px]">
              <div className="text-[#8B8B8B]">Lets</div>
              <div className="text-[#8B8B8B]">Do Work</div>
              <div className="text-[#2C2C2C]">Together.</div>
            </div>
            <a
              href="mailto:oxama7287@gmail.com"
              className="flex w-[351px] items-center justify-center bg-[#2C2C2C] p-5 font-['Satoshi',sans-serif] text-[20px] font-medium text-[#FCFCFC] transition-transform duration-200 ease-out active:scale-[0.98]"
            >
              start a conversation
            </a>
          </div>

          <div className="pointer-events-auto absolute left-[1239px] top-[460px] flex w-[351px] flex-col items-start">
            <div className="mb-6 font-['Satoshi',sans-serif] text-[24px] font-medium capitalize tracking-[-0.461px] text-[#939393]">
              socials
            </div>
            <div className="flex gap-[17.57px]">
              {SOCIALS.map((s) => (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.url.replace("https://www.", "").split("/")[0]}
                  className="block font-['Satoshi',sans-serif] text-[92.144px] font-bold leading-[92.144px] tracking-[-4.607px] text-[#2C2C2C] transition-opacity duration-200 hover:opacity-60"
                >
                  {s.name}
                </a>
              ))}
            </div>
          </div>

          <div className="pointer-events-auto absolute bottom-0 left-0 flex w-full items-center justify-between px-[96px] pb-[40px] font-['Satoshi',sans-serif] text-[20px] font-medium">
            <div className="text-[#2c2c2c]">© 2026 AWESOMAA1. Design that moves brands forward.</div>
            <FooterNav className="flex gap-[80px]" />
          </div>
        </motion.div>
      </div>
    </>
  );
}

/* ───────────────────────── Compact ───────────────────────── */

/** the settled photo card: portrait-ish, sits under the nav, never taller than 30% of the screen */
const cardGeom = (vw: number, vh: number) => {
  const bh = Math.min(vw * 0.515, vh * 0.3);
  const bw = bh / 1.12;
  const cy = Math.max(bh / 2 + 76, vh * 0.21);
  return { bw, bh, cy };
};

function ContactCompact({ p }: { p: P }) {
  const white = useTransform(p, [0.25, 0.55], [0, 1], { ease: FE });
  const introOpacity = useTransform(p, [0.02, 0.25, 0.4], [0, 1, 0], { ease: FE });
  const finalOpacity = useTransform(p, [0.55, 0.88], [0, 1], { ease: FE });
  const finalY = useTransform(p, [0.55, 0.88], [28, 0], { ease: FE });
  const shade = useTransform(p, [0.45, 0.6], [0.2, 0], { ease: FE });

  // Window: full-bleed → a small centred card in the upper part of the screen
  const k = [0.25, 0.55];
  const { w: vw0, h: vh0 } = useViewport();
  const g = cardGeom(vw0, vh0);
  const sx = useKeyed(p, k, (vw, vh) => [1, cardGeom(vw, vh).bw / vw], figmaEase);
  const sy = useKeyed(p, k, (vw, vh) => [1, cardGeom(vw, vh).bh / vh], figmaEase);
  const ty = useKeyed(p, k, (vw, vh) => [0, cardGeom(vw, vh).cy - vh / 2], figmaEase);
  const counterX = useTransform(sx, (s) => 1 / s);
  const counterY = useTransform(sy, (s) => 1 / s);
  const photoScale = useKeyed(
    p,
    k,
    (vw, vh) => {
      const c = cardGeom(vw, vh);
      return [1, cover(c.bw, c.bh) / cover(vw, vh)];
    },
    figmaEase
  );

  const big =
    "font-['Satoshi',sans-serif] whitespace-nowrap text-[clamp(48px,14.5vw,160px)] font-black capitalize leading-[1.02] tracking-[-0.04em] text-[#D6D6D3]";

  return (
    <>
      <motion.div className="absolute inset-0 z-0 bg-white" style={{ opacity: white }} />

      <motion.div className="absolute inset-0 z-[1]" style={{ y: ty, scaleX: sx, scaleY: sy, willChange: "transform" }}>
        <div className="absolute inset-0 overflow-hidden">
          <motion.div className="absolute inset-0" style={{ scaleX: counterX, scaleY: counterY }}>
            <motion.img
              src={imgDesigner}
              alt="Designer"
              decoding="async"
              draggable={false}
              className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
              style={{ width: `max(100vw, calc(100vh * ${IMG_W / IMG_H}))`, height: "auto", scale: photoScale }}
            />
          </motion.div>
          <motion.div className="absolute inset-0 bg-black" style={{ opacity: shade }} />
        </div>
      </motion.div>

      <motion.div
        className="pointer-events-none absolute inset-0 z-10 flex flex-col items-start justify-center px-[clamp(22px,7vw,64px)]"
        style={{ opacity: introOpacity }}
      >
        <div className={big}>your go to</div>
        <div className={`${big} self-end`}>designer</div>
      </motion.div>

      <motion.div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col px-[clamp(22px,7vw,64px)] pb-[max(20px,3svh)]"
        style={{ opacity: finalOpacity, y: finalY, paddingTop: g.cy + g.bh / 2 + 22 }}
      >
        <div className="pointer-events-auto font-['Satoshi',sans-serif] text-[clamp(40px,12.5vw,84px)] font-black capitalize leading-[0.92] tracking-[-0.03em]">
          <div className="text-[#8B8B8B]">Lets Do Work</div>
          <div className="text-[#2C2C2C]">Together.</div>
        </div>

        <a
          href="mailto:oxama7287@gmail.com"
          className="pointer-events-auto mt-[clamp(14px,2.6svh,28px)] flex w-full max-w-[420px] items-center justify-center bg-[#2C2C2C] p-[clamp(15px,2.4svh,20px)] font-['Satoshi',sans-serif] text-[clamp(16px,4.4vw,20px)] font-medium text-[#FCFCFC] transition-transform duration-200 ease-out active:scale-[0.98]"
        >
          start a conversation
        </a>

        <div className="pointer-events-auto mt-[clamp(16px,3svh,36px)]">
          <div className="mb-1 font-['Satoshi',sans-serif] text-[16px] font-medium capitalize text-[#939393]">socials</div>
          <div className="flex gap-3">
            {SOCIALS.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-['Satoshi',sans-serif] text-[clamp(52px,16vw,88px)] font-bold leading-[1] tracking-[-0.05em] text-[#2C2C2C]"
              >
                {s.name}
              </a>
            ))}
          </div>
        </div>

        <div className="pointer-events-auto mt-auto flex flex-col gap-3 pt-6 font-['Satoshi',sans-serif] text-[13px] font-medium text-[#2c2c2c]">
          <FooterNav className="flex gap-5" />
          <div className="opacity-70">© 2026 AWESOMAA1. Design that moves brands forward.</div>
        </div>
      </motion.div>
    </>
  );
}

export function ContactSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const compact = useIsCompact();
  const scrollYProgress = useSectionProgress(containerRef, "pinned");

  return (
    <div ref={containerRef} className="relative h-[400vh] bg-[#0c0c0c]">
      <div className="sticky top-0 flex h-screen w-full items-center justify-center overflow-hidden bg-[#0c0c0c]">
        {compact ? <ContactCompact p={scrollYProgress} /> : <ContactStage p={scrollYProgress} />}
      </div>
    </div>
  );
}
