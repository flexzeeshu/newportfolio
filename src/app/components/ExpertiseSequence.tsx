import { motion, useTransform, type MotionValue } from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { useIsCompact, useStageScale, useViewport, type SectionTimeline } from "../../lib/hooks";
import { easeSoft, lerpKeys, useGlide, useScene, usePromote } from "../../lib/motion";
import { EXPERTISE_MEDIA } from "../../lib/media";
import { Curtain, Section, StageCanvas } from "./Stage";

/* ════════════════════════════════════════════════════════════════════
 * EXPERTISE
 *
 *  -1 → 0  the headline slides in from both sides while this page covers
 *          "Who I am" (no blank screen at the seam)
 *  0.04    a #0c0c0c curtain rises; the headline inverts exactly at its
 *          edge (a crossfade went through an unreadable grey frame)
 *  0.12    headline shrinks into a label, the skills rise, image + copy in
 *  0.20 …  one beat per skill: the active row steps forward, the film
 *          strip advances, the one-liner swaps (old out, then new in)
 *
 * The headline's 900→700 weight swap is not restored: weight can't be
 * tweened without layout, a crossfade of two weights double-exposes, and
 * at label size Satoshi Black matches the other section titles.
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const SKILLS = ["Product design", "UX Strategy", "Brand & Visual Identity", "Growth-Focused Design"];
const ALTS = SKILLS;
const COPY = [
  "Making products feel intuitive before they need explaining.",
  "Fixing friction, confusion, and “what the hell am I supposed to click?”",
  "Visual systems with personality, presence, and something worth remembering.",
  "Design decisions built to grab attention, shape behavior, and actually move things forward.",
];

// The entrance is the one big move that lands on the previous section's last frame,
// so it is slow and soft: the headline glides in across the whole seam (and settles a
// beat into the pin) and the curtain rises on the sine ease. The steep site curve made
// both read as a flash.
const ARRIVE = [-0.95, 0.03]; // headline slides in from both sides
const CURTAIN: [number, number] = [0.04, 0.14];
// every move below is also on the soft ease, with a little more room than before
// (the headline shrink and each skill step were ~0.45-0.65 screens of scroll)
const SHRINK = [0.12, 0.25];
const BODY = [0.19, 0.27];
// a skill becomes active over [T, T + STEP]
const T = [0.2, 0.42, 0.6, 0.78];
const STEP = 0.1;
const DIM = 0.42;

/* ───────────────────────── shared beats ───────────────────────── */

function useSkill(s: P, k: number, shift: number) {
  const on = [T[k], T[k] + STEP];
  const keys = k < 3 ? [...on, T[k + 1], T[k + 1] + STEP] : on;
  const vals = k < 3 ? [0, 1, 1, 0] : [0, 1];
  const opacity = useGlide(s, keys, vals.map((v) => DIM + (1 - DIM) * v));
  const x = useGlide(s, keys, vals.map((v) => v * shift));
  return { opacity, x };
}

function Skill({ s, k, shift, className }: { s: P; k: number; shift: number; className: string }) {
  const style = useSkill(s, k, shift);
  return (
    <motion.p className={className} style={style}>
      {SKILLS[k]}
    </motion.p>
  );
}

/** One-liner k: in after the previous one has left, out before the next arrives. */
function CopyLine({ s, k, className }: { s: P; k: number; className: string }) {
  const inKeys = k === 0 ? [BODY[0], BODY[1]] : [T[k] + STEP / 2, T[k] + STEP];
  const keys = k < 3 ? [...inKeys, T[k + 1], T[k + 1] + STEP / 2] : inKeys;
  const vals = k < 3 ? [0, 1, 1, 0] : [0, 1];
  const opacity = useGlide(s, keys, vals);
  const y = useGlide(s, keys, k < 3 ? [16, 0, 0, -16] : [16, 0]);
  return (
    <motion.p className={`col-start-1 row-start-1 ${className}`} style={{ opacity, y }}>
      {COPY[k]}
    </motion.p>
  );
}

/** film strip: four stacked images, one step per skill */
function useFilm(s: P) {
  return useGlide(
    s,
    [T[1], T[1] + STEP, T[2], T[2] + STEP, T[3], T[3] + STEP],
    ["0%", "-25%", "-25%", "-50%", "-50%", "-75%"]
  );
}

function Film({ s, sizes, className }: { s: P; sizes: string; className: string }) {
  const y = useFilm(s);
  const promote = usePromote(s, BODY[0], 1);
  return (
    <div className={`relative overflow-hidden rounded-lg bg-[#1a1a1a] ${className}`}>
      <motion.div className="absolute inset-x-0 top-0 h-[400%]" style={{ y, willChange: promote }}>
        {EXPERTISE_MEDIA.map((m, i) => (
          <img
            key={i}
            src={m.src}
            srcSet={m.srcSet}
            sizes={sizes}
            alt={ALTS[i]}
            className="block h-1/4 w-full object-cover"
            decoding="async"
            draggable={false}
          />
        ))}
      </motion.div>
    </div>
  );
}

/* ───────────────────────── Desktop stage ───────────────────────── */

type Head = { leftX: P; rightX: P; leftY: P; rightY: P; scale: P };

/** arrive, hold, then shrink to a label: all on the soft ease so x stays in step with y + scale */
function useHeadX(s: P, vals: number[]) {
  return useTransform(s, [ARRIVE[0], ARRIVE[1], SHRINK[0], SHRINK[1]], vals, { ease: [easeSoft, easeSoft, easeSoft] });
}

function useDeskHead(s: P): Head {
  return {
    leftX: useHeadX(s, [-153, 1067, 1067, 1278]),
    rightX: useHeadX(s, [2071, 1090, 1090, 1295]),
    leftY: useGlide(s, SHRINK, [462, 378]),
    rightY: useGlide(s, SHRINK, [467, 383]),
    scale: useGlide(s, SHRINK, [1, 48 / 132]),
  };
}

function DeskHeadline({ h, strong, weak }: { h: Head; strong: string; weak: string }) {
  const cls =
    "absolute left-0 top-0 whitespace-nowrap font-['Satoshi',sans-serif] text-[132px] font-black capitalize leading-[1.1] tracking-[-0.02em]";
  return (
    <StageCanvas>
      <motion.p
        className={`${cls} -translate-x-full text-right`}
        style={{ x: h.leftX, y: h.leftY, scale: h.scale, color: strong, transformOrigin: "100% 0" }}
      >
        The stuff I'm
      </motion.p>
      <motion.p className={cls} style={{ x: h.rightX, y: h.rightY, scale: h.scale, color: weak, transformOrigin: "0 0" }}>
        good at.
      </motion.p>
    </StageCanvas>
  );
}

function ExpertiseStage({ s }: { s: P }) {
  const scale = useStageScale();
  const head = useDeskHead(s);
  const skillsY = useGlide(s, SHRINK, [1191, 466]);
  const bodyOpacity = useGlide(s, BODY, [0, 1]);
  const bodyY = useGlide(s, BODY, [48, 0]);

  return (
    <>
      <DeskHeadline h={head} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={s} range={CURTAIN} color="#0c0c0c" ease={easeSoft}>
        <DeskHeadline h={head} strong="#fffff9" weak="#6f6f6c" />
      </Curtain>

      <StageCanvas>
        <motion.div className="absolute left-[1006px] top-0 flex flex-col gap-5" style={{ y: skillsY }}>
          {SKILLS.map((_, k) => (
            <Skill
              key={k}
              s={s}
              k={k}
              shift={28}
              className="whitespace-nowrap font-['Satoshi',sans-serif] text-[64px] font-bold capitalize leading-[1.1] tracking-[-1.28px] text-white"
            />
          ))}
        </motion.div>

        <motion.div className="absolute left-[247px] top-[407px] w-[593px]" style={{ opacity: bodyOpacity, y: bodyY }}>
          <Film s={s} sizes={`${Math.round(593 * scale)}px`} className="h-[417px] w-[593px]" />
          <div className="mt-[28px] grid">
            {COPY.map((_, k) => (
              <CopyLine
                key={k}
                s={s}
                k={k}
                className="font-['Satoshi',sans-serif] text-[32px] capitalize leading-[1.15] tracking-[-0.64px] text-white"
              />
            ))}
          </div>
        </motion.div>
      </StageCanvas>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait / short landscape) ───────────────────────── */

const LABEL_SCALE = 0.46; // the headline's size once it has settled into a label

function CompactHeadline({ s, strong, weak, y }: { s: P; strong: string; weak: string; y: MotionValue<number | string> }) {
  const lx = useGlide(s, ARRIVE, ["-110vw", "0vw"]);
  const rx = useGlide(s, ARRIVE, ["110vw", "0vw"]);
  const scale = useGlide(s, SHRINK, [1, LABEL_SCALE]);
  return (
    <div className="absolute inset-x-0 top-0 h-[100svh]">
      <motion.div
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))]"
        style={{ y, scale, transformOrigin: "50% 50%" }}
      >
        <div className="flex flex-col items-center text-center font-['Satoshi',sans-serif] text-[clamp(44px,min(13vw,10svh),120px)] font-black capitalize leading-[1.08] tracking-[-0.03em]">
          <motion.p className="whitespace-nowrap" style={{ x: lx, color: strong }}>
            The stuff I'm
          </motion.p>
          <motion.p className="whitespace-nowrap" style={{ x: rx, color: weak }}>
            good at.
          </motion.p>
        </div>
      </motion.div>
    </div>
  );
}

/*
 * Landscape (short phones, and 4:3 tablets / small laptop windows): the image sits beside the list.
 * The settled label and the body are placed as one group, centred in the screen height below the
 * nav row, so a tall landscape screen doesn't leave its bottom third empty. The body's height is
 * measured (it depends on the type sizes), the label's is known from its font size.
 */
const NAV_ROOM = 76; // px kept clear for the nav row
function useLandGroup(land: boolean, w: number, h: number) {
  const body = useRef<HTMLDivElement>(null);
  const [bodyH, setBodyH] = useState(0);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !land) return;
    const ro = new ResizeObserver(() => setBodyH(el.offsetHeight));
    ro.observe(el);
    setBodyH(el.offsetHeight);
    return () => ro.disconnect();
  }, [land]);
  const font = Math.min(120, Math.max(44, Math.min(0.13 * w, 0.1 * h)));
  const labelH = font * 2 * 1.08 * LABEL_SCALE;
  const gap = Math.min(28, Math.max(12, 0.03 * h));
  const groupH = labelH + gap + bodyH;
  const top = Math.max(NAV_ROOM, (h - groupH) / 2);
  return { body, labelY: top + labelH / 2 - h / 2, bodyTop: top + labelH + gap };
}

function ExpertiseCompact({ s }: { s: P }) {
  const { w, h, sh } = useViewport();
  // landscape: image beside the list, the stacked layout is taller than the screen
  const land = w / h >= 1;
  const bodyOpacity = useGlide(s, BODY, [0, 1]);
  const bodyY = useGlide(s, [SHRINK[0], BODY[1]], ["10svh", "0svh"]);
  // laid out in the always-visible height (the headline box is 100svh tall)
  const group = useLandGroup(land, w, sh);
  const labelY = useRef(group.labelY);
  labelY.current = group.labelY;
  // settles as a label just under the nav row (portrait), or atop the centred group (landscape)
  const portraitY = useGlide(s, SHRINK, ["0svh", "-36svh"]);
  const landY = useTransform(s, (v) => lerpKeys(v, SHRINK, [0, labelY.current], easeSoft));
  const y = land ? landY : portraitY;

  return (
    <>
      <CompactHeadline s={s} strong="#2c2c2c" weak="#aeaeae" y={y} />
      <Curtain p={s} range={CURTAIN} color="#0c0c0c" ease={easeSoft}>
        <CompactHeadline s={s} strong="#fffff9" weak="#6f6f6c" y={y} />
      </Curtain>

      <motion.div
        ref={group.body}
        className={`absolute inset-x-0 mx-auto flex gap-[clamp(12px,3svh,28px)] px-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))] ${land ? "max-w-[1200px] flex-row items-center gap-[5vw]" : "top-[21svh] max-w-[620px] flex-col"}`}
        style={{ opacity: bodyOpacity, y: bodyY, top: land ? group.bodyTop : undefined }}
      >
        <Film s={s} sizes={land ? "40vw" : "min(576px, 86vw)"} className={land ? "aspect-[593/417] max-h-[60svh] w-[40vw] shrink-0" : "aspect-[593/417] max-h-[31svh] w-full"} />

        <div className={land ? "flex min-w-0 flex-1 flex-col gap-[3svh]" : "contents"}>
        <div className="flex flex-col gap-[0.35em] font-['Satoshi',sans-serif] text-[clamp(20px,min(7.4vw,4.4svh),48px)] font-bold capitalize leading-[1.08] tracking-[-0.02em] text-white">
          {SKILLS.map((_, k) => (
            <Skill key={k} s={s} k={k} shift={14} className="" />
          ))}
        </div>

        <div className="grid min-h-[3.8em] font-['Satoshi',sans-serif] text-[clamp(15px,min(4.4vw,2.6svh),24px)] capitalize leading-[1.25] tracking-[-0.01em] text-white/85">
          {COPY.map((_, k) => (
            <CopyLine key={k} s={s} k={k} className="text-pretty" />
          ))}
        </div>
        </div>
      </motion.div>
    </>
  );
}

function ExpertiseScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const s = useScene(t);
  return compact ? <ExpertiseCompact s={s} /> : <ExpertiseStage s={s} />;
}

export function ExpertiseSequence() {
  return (
    <Section id="expertise" className="bg-[#f9f9f9]">
      {(t) => (
        <div className="absolute inset-0 bg-[#f9f9f9]">
          <ExpertiseScene t={t} />
        </div>
      )}
    </Section>
  );
}
