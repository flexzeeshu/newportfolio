import { motion, animate, useTransform, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSectionProgress } from "../../lib/hooks";
import { scroller } from "../../lib/scroller";
import imgHero from "figma:asset/f86da7fd626a01ceb96b847d0ceddf1eb065f3fd.webp";

/* ════════════════════════════════════════════════════════════════════
 * HERO
 *
 * The portrait "opens up" in three beats — small landscape window →
 * tall portrait slit → full bleed — exactly like the Figma prototype,
 * but built only from compositor-friendly properties:
 *
 *   • the window is a `clip-path: inset()` on a full-size layer
 *   • the photo inside is scaled with `transform`
 *
 * The old version animated `width` / `height` of a 5 MB image, which
 * forced layout + a full re-raster of the picture on every frame.
 * Nothing in here touches layout while animating.
 * ════════════════════════════════════════════════════════════════════ */

const EASE = [0.65, 0.03, 0.33, 0.97] as const; // Figma "smart animate" curve
const EASE_OUT = [0.16, 1, 0.3, 1] as const; // expo-ish ease-out for text

// natural size of the optimized hero photo
const NAT_W = 2560;
const NAT_H = 1237;

// beat durations (s)
const D1 = 0.8; // → small window
const D2 = 0.8; // → tall slit
const D3 = 1.2; // → full bleed
const TOTAL = D1 + D2 + D3;

type Frames = { clip: string[]; scale: number[] };

/** Window sizes + the matching photo scale, derived from the live viewport. */
function buildFrames(): Frames {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const wide = vw >= 1024;

  const w1 = vw * (wide ? 0.2755 : vw >= 640 ? 0.4 : 0.62);
  const h1 = w1 * 0.518;
  const w2 = vw * (wide ? 0.397 : vw >= 640 ? 0.5 : 0.74);
  const h2 = vh;

  const clip = (w: number, h: number) => {
    const y = (vh - h) / 2;
    const x = (vw - w) / 2;
    return `inset(${y}px ${x}px ${y}px ${x}px)`;
  };
  // cover-fit scale of the photo for a window, relative to full-bleed
  const cover = (w: number, h: number) => Math.max(w / NAT_W, h / NAT_H);
  const full = cover(vw, vh);
  const ratio = (w: number, h: number) => cover(w, h) / full;

  const r1 = ratio(w1, h1);
  return {
    clip: [clip(w1 * 0.8, h1 * 0.8), clip(w1, h1), clip(w2, h2), clip(vw, vh)],
    scale: [r1 * 0.8, r1, ratio(w2, h2), 1],
  };
}

const lineVariants = {
  out: { transform: "translateY(110%)", transition: { duration: 0 } },
  in: (i: number) => ({
    transform: "translateY(0%)",
    transition: { duration: 1.05, ease: EASE_OUT, delay: i * 0.11 },
  }),
};

const paraVariants = {
  out: { opacity: 0, transform: "translateY(18px)", transition: { duration: 0 } },
  in: {
    opacity: 1,
    transform: "translateY(0px)",
    transition: { duration: 1.0, ease: EASE_OUT, delay: 0.38 },
  },
};

export function HeroSequence({ play }: { play: boolean }) {
  const reduce = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);

  const [decoded, setDecoded] = useState(false);
  const [textIn, setTextIn] = useState(false);
  const started = useRef(false);
  const running = useRef<{ stop: () => void }[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const scrollYProgress = useSectionProgress(containerRef, "full");

  // Scroll-linked exit (transform + opacity only)
  const photoScale = useTransform(scrollYProgress, [0, 1], [1, 1.12]);
  const photoOpacity = useTransform(scrollYProgress, [0.8, 1], [1, 0]);
  const textOpacity = useTransform(scrollYProgress, [0.35, 0.65], [1, 0]);
  const textY = useTransform(scrollYProgress, [0.35, 0.65], [0, -48]);

  // Decode the photo while the title sequence is still playing, so the reveal
  // never waits on (or janks from) image decoding.
  useEffect(() => {
    let alive = true;
    const im = new Image();
    im.src = imgHero;
    const done = () => alive && setDecoded(true);
    if (im.decode) im.decode().then(done, done);
    else im.onload = im.onerror = done;
    return () => {
      alive = false;
    };
  }, []);

  const stopAll = useCallback(() => {
    running.current.forEach((a) => a.stop());
    running.current = [];
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const run = useCallback(
    (from: 0 | 2) => {
      const frame = frameRef.current;
      const img = imgRef.current;
      const scrim = scrimRef.current;
      if (!frame || !img || !scrim) return;

      const g = buildFrames();
      const track = (a: { stop: () => void }) => running.current.push(a);

      if (reduce) {
        frame.style.clipPath = g.clip[3];
        img.style.transform = "scale(1)";
        track(animate(frame, { opacity: [0, 1] }, { duration: 0.5 }));
        track(animate(scrim, { opacity: [0, 1] }, { duration: 0.5 }));
        setTextIn(true);
        return;
      }

      if (from === 0) {
        const times = [0, D1 / TOTAL, (D1 + D2) / TOTAL, 1];
        track(
          animate(
            frame,
            { clipPath: g.clip, opacity: [0, 1, 1, 1] },
            { duration: TOTAL, times, ease: [EASE, EASE, EASE] }
          )
        );
        track(
          animate(
            img,
            { transform: g.scale.map((s) => `scale(${s})`) },
            { duration: TOTAL, times, ease: [EASE, EASE, EASE] }
          )
        );
        track(
          animate(
            scrim,
            { opacity: [0, 0, 1] },
            { duration: TOTAL, times: [0, (D1 + D2) / TOTAL, 1], ease: EASE }
          )
        );
        // copy lands while the window is still opening — never after it
        timers.current.push(setTimeout(() => setTextIn(true), (D1 + D2 + 0.15) * 1000));
      } else {
        track(animate(frame, { clipPath: [g.clip[2], g.clip[3]] }, { duration: D3, ease: EASE }));
        track(
          animate(
            img,
            { transform: [`scale(${g.scale[2]})`, "scale(1)"] },
            { duration: D3, ease: EASE }
          )
        );
        track(animate(scrim, { opacity: [0, 1] }, { duration: D3, ease: EASE }));
        timers.current.push(setTimeout(() => setTextIn(true), 450));
      }
    },
    [reduce]
  );

  // Kick off once the title sequence releases and the photo is decoded
  useEffect(() => {
    if (play && decoded && !started.current) {
      started.current = true;
      run(0);
    }
  }, [play, decoded, run]);

  // Coming back to the top (nav / keys): re-open the last beat and re-type the copy
  useEffect(() => {
    scroller.setReturnToHero(() => {
      const frame = frameRef.current;
      const img = imgRef.current;
      const scrim = scrimRef.current;
      if (!started.current || !frame || !img || !scrim) return;
      stopAll();
      const g = buildFrames();
      frame.style.opacity = "1";
      frame.style.clipPath = g.clip[2];
      img.style.transform = `scale(${g.scale[2]})`;
      scrim.style.opacity = "0";
      setTextIn(false);
      timers.current.push(setTimeout(() => run(2), 700));
    });
    return () => {
      scroller.setReturnToHero(null);
      stopAll();
    };
  }, [run, stopAll]);

  return (
    <div ref={containerRef} className="relative h-[250vh] bg-[#030301]">
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        {/* Photo layer */}
        <motion.div
          className="absolute inset-0 z-20"
          style={{ scale: photoScale, opacity: photoOpacity, willChange: "transform, opacity" }}
        >
          <div
            ref={frameRef}
            className="absolute inset-0 overflow-hidden"
            style={{ opacity: 0, clipPath: "inset(50% 50% 50% 50%)", willChange: "clip-path, opacity" }}
          >
            <div className="absolute inset-0 flex items-center justify-center">
              <img
                ref={imgRef}
                src={imgHero}
                alt="Portrait of the designer"
                width={NAT_W}
                height={NAT_H}
                decoding="async"
                {...({ fetchpriority: "high" } as Record<string, string>)}
                draggable={false}
                className="pointer-events-none max-w-none flex-none select-none"
                style={{
                  // always at least cover-size for the viewport; scaled down by the reveal
                  width: `max(100vw, calc(100vh * ${NAT_W / NAT_H}))`,
                  height: "auto",
                  transform: "scale(0.1)",
                  willChange: "transform",
                }}
              />
            </div>
            {/* readability scrim: soft wash everywhere + deeper at the bottom on small screens */}
            <div ref={scrimRef} className="absolute inset-0" style={{ opacity: 0 }}>
              <div className="absolute inset-0 bg-black/20" />
              <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/70 to-transparent lg:hidden" />
              <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-black/50 to-transparent lg:hidden" />
            </div>
          </div>
        </motion.div>

        {/* Copy */}
        <motion.div
          className="pointer-events-none absolute inset-0 z-30 mx-auto flex w-full max-w-[1920px] flex-col justify-end gap-6 px-[clamp(20px,3.125vw,60px)] pb-[calc(11svh+env(safe-area-inset-bottom))] lg:flex-row lg:items-center lg:justify-between lg:pb-[2vh]"
          style={{ opacity: textOpacity, y: textY }}
          initial={false}
          animate={textIn ? "in" : "out"}
        >
          <h1 className="font-['Satoshi',sans-serif] text-[clamp(42px,11.5vw,104px)] font-black capitalize leading-[1.1] tracking-[-0.04em] text-[#fffff9] lg:text-[clamp(44px,5.2vw,104px)] lg:tracking-[-0.02em]">
            {[
              ["Less ", "noise."],
              ["More ", "impact."],
            ].map(([a, b], i) => (
              <span key={a} className="block overflow-hidden py-[0.05em] -my-[0.05em]">
                <motion.span custom={i} variants={lineVariants} className="block whitespace-nowrap">
                  <span>{a}</span>
                  <span className="text-white/45 lg:text-[#2c2c2c]">{b}</span>
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.p
            variants={paraVariants}
            className="max-w-[34ch] font-['Satoshi',sans-serif] text-[clamp(18px,4.6vw,30px)] leading-[1.25] tracking-tight text-[#fffff9] text-pretty lg:w-[calc(50vw-310px)] lg:max-w-[588px] lg:text-[clamp(18px,2.2vw,44px)] lg:leading-[1.2]"
          >
            I Design products and brands that feel clear, human, and{" "}
            <span className="font-bold">hard to forget.</span>
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}
