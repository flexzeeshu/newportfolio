import { motion, animate, useTransform, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SectionTimeline } from "../../lib/hooks";
import { scroller } from "../../lib/scroller";
import { EASE, EASE_OUT } from "../../lib/motion";
import { Section } from "./Stage";
import imgHero from "../../assets/hero-portrait.webp";

/* ════════════════════════════════════════════════════════════════════
 * HERO
 *
 * The portrait "opens up" in three beats — small landscape window →
 * tall portrait slit → full bleed — built only from compositor-friendly
 * properties:
 *
 *   • the window is a `clip-path: inset()` on a full-size layer
 *   • the photo inside is scaled with `transform`
 *
 * Scrolling away: the copy lifts out within the first half-screen (the
 * page answers the very first wheel tick), the photo keeps a slow push-in,
 * and "Who I am" slides over it (see Section).
 * ════════════════════════════════════════════════════════════════════ */

// natural size of the hero photo
const NAT_W = 1672;
const NAT_H = 941;
/*
 * The photo is 16:9 and the head sits near its top. On a wider-than-16:9 window
 * (a browser on a 1080p screen is ~2:1) a centred crop would shave the space
 * above the hair to almost nothing, so only this share of the overflow comes
 * off the top; the rest comes off the bottom (0.5 = centred).
 */
const HEADROOM = 0.25;

/** CSS for the photo's top edge: minus HEADROOM of whatever overflows the viewport vertically. */
const HERO_TOP = `((100vh - max(100vw * ${NAT_H / NAT_W}, 100vh)) * ${HEADROOM})`;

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
  const full = Math.max(vw / NAT_W, vh / NAT_H);
  // The photo is scaled about the row that sits on the viewport's centre line. With the
  // crop biased towards the bottom that row is above the photo's middle, so a centred
  // window has to be covered by the *shorter* reach from it (to the photo's top edge).
  const over = NAT_H * full - vh;
  const row = (vh / 2 + over * HEADROOM) / full;
  const reach = Math.min(row, NAT_H - row);
  // cover-fit scale of the photo for a window, relative to full-bleed
  const cover = (w: number, h: number) => Math.max(w / NAT_W, (h / (2 * reach)) * 1.002);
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

function HeroStage({ t, play }: { t: SectionTimeline; play: boolean }) {
  const reduce = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);

  const [decoded, setDecoded] = useState(false);
  const [textIn, setTextIn] = useState(false);
  const started = useRef(false);
  const running = useRef<{ stop: () => void }[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Scroll-linked exit (transform + opacity only)
  const photoScale = useTransform(t.progress, [0, 1], [1, reduce ? 1 : 1.08]);
  const textOpacity = useTransform(t.progress, [0, 0.6], [1, 0]);
  const textY = useTransform(t.progress, [0, 0.6], [0, reduce ? 0 : -48]);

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

  /** Promote the reveal layers only while they move; two full-screen textures freed afterwards. */
  const layers = (on: boolean) => {
    if (frameRef.current) frameRef.current.style.willChange = on ? "clip-path, opacity" : "auto";
    if (imgRef.current) imgRef.current.style.willChange = on ? "transform" : "auto";
  };

  const run = useCallback(
    (from: 0 | 2) => {
      const frame = frameRef.current;
      const img = imgRef.current;
      const scrim = scrimRef.current;
      if (!frame || !img || !scrim) return;

      const g = buildFrames();
      const track = (a: { stop: () => void }) => running.current.push(a);
      const settle = (ms: number) => timers.current.push(setTimeout(() => layers(false), ms));

      if (reduce) {
        frame.style.clipPath = g.clip[3];
        img.style.transform = "scale(1)";
        track(animate(frame, { opacity: [0, 1] }, { duration: 0.5 }));
        track(animate(scrim, { opacity: [0, 1] }, { duration: 0.5 }));
        setTextIn(true);
        return;
      }

      layers(true);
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
        // copy starts once the window is ~80% open, so it lands as the photo settles
        timers.current.push(setTimeout(() => setTextIn(true), (D1 + D2 + D3 * 0.8) * 1000));
        settle(TOTAL * 1000 + 100);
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
        timers.current.push(setTimeout(() => setTextIn(true), D3 * 0.8 * 1000));
        settle(D3 * 1000 + 100);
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
    <>
      {/* Photo layer */}
      <motion.div className="absolute inset-0 z-20" style={{ scale: photoScale, willChange: "transform" }}>
        <div
          ref={frameRef}
          className="absolute inset-0 overflow-hidden"
          style={{ opacity: 0, clipPath: "inset(50% 50% 50% 50%)" }}
        >
          {/* absolute + translate centring: flex "center" falls back to start when the photo overflows */}
          <img
            ref={imgRef}
            src={imgHero}
            alt="Portrait of the designer"
            width={NAT_W}
            height={NAT_H}
            decoding="async"
            {...({ fetchpriority: "high" } as Record<string, string>)}
            draggable={false}
            className="pointer-events-none absolute left-1/2 max-w-none -translate-x-1/2 select-none"
            style={{
              // always at least cover-size for the viewport; scaled down by the reveal
              width: `max(100%, calc(100vh * ${NAT_W / NAT_H}))`,
              height: "auto",
              // HEADROOM of the vertical overflow is cropped off the top (none when the photo is height-bound)
              top: `calc(${HERO_TOP})`,
              // the reveal scales about the viewport's centre line, wherever that falls on the photo
              transformOrigin: `50% calc(50vh - ${HERO_TOP})`,
              transform: "scale(0.1)",
            }}
          />
          {/* readability scrim: soft wash everywhere + deeper at the bottom on small screens */}
          <div ref={scrimRef} className="absolute inset-0" style={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/20" />
            <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/70 to-transparent lg:hidden" />
            <div className="absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-black/50 to-transparent lg:hidden" />
          </div>
        </div>
      </motion.div>

      {/* Copy — laid out in the *small* viewport, so a phone's URL bar never covers it */}
      <motion.div
        className="pointer-events-none absolute inset-x-0 top-0 z-30 mx-auto flex h-[100svh] w-full max-w-[1920px] flex-col justify-end gap-6 pb-[calc(9svh+env(safe-area-inset-bottom))] pl-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-left))] pr-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-right))] lg:flex-row lg:items-center lg:justify-between lg:pb-[2vh]"
        style={{ opacity: textOpacity, y: textY }}
        initial={false}
        animate={textIn ? "in" : "out"}
      >
        <h1 className="font-['Satoshi',sans-serif] text-[clamp(42px,min(11.5vw,9svh),104px)] font-black capitalize leading-[1.1] tracking-[-0.04em] text-[#fffff9] lg:text-[clamp(44px,5.2vw,104px)] lg:tracking-[-0.02em]">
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
          className="max-w-[34ch] font-['Satoshi',sans-serif] text-[clamp(18px,min(4.6vw,3.4svh),30px)] leading-[1.25] tracking-tight text-[#fffff9] text-pretty lg:w-[calc(50vw-310px)] lg:max-w-[588px] lg:text-[clamp(18px,2.2vw,44px)] lg:leading-[1.2]"
        >
          I Design products and brands that feel clear, human, and{" "}
          <span className="font-bold">hard to forget.</span>
        </motion.p>
      </motion.div>
    </>
  );
}

export function HeroSequence({ play }: { play: boolean }) {
  return (
    <Section id="hero" className="bg-[#030301]">
      {(t) => <HeroStage t={t} play={play} />}
    </Section>
  );
}
