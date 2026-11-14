import { motion, useMotionValueEvent, useTransform, type MotionStyle, type MotionValue } from "motion/react";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { useIsCompact, useStageScale, useViewport, type SectionTimeline } from "../../lib/hooks";
import { easeSoft, useGlide, useKeyed, useScene, usePromote } from "../../lib/motion";
import { WORK_MEDIA } from "../../lib/media";
import { scroller } from "../../lib/scroller";
import { SECTIONS, sectionY } from "../../lib/sections";
import { Curtain, Section, StageCanvas } from "./Stage";

/* ════════════════════════════════════════════════════════════════════
 * SELECTED WORK
 *
 * A card is laid out once at its "active" size and every other state is a
 * transform of it (the Figma states all differ by one 0.7009 ratio), so
 * nothing re-lays-out while scrolling.
 *
 *  -1 → 0  "Selected Work" arrives on the incoming page
 *  0.03    a black curtain rises, the title inverts at its edge
 *  0.08 …  one beat per project, every 0.22: the new card glides in from
 *          the right as the previous one steps back to the left
 *  0.83    the last project holds until Contact slides over it (it used to
 *          leave and the section ended on an empty black screen)
 * ════════════════════════════════════════════════════════════════════ */

type P = MotionValue<number>;

const projects = [
  {
    number: "01",
    title: "Bytkey",
    tags: ["UX Design", "Finance Mobile App", "Notion Case Study"],
    overlay: "rgba(0,0,0,0.2)",
    link: "https://www.notion.so/awesomaa1/Bytekey-Fintech-App-1f044606a6a9803c9ac2cd76d2deb34b",
  },
  {
    number: "02",
    title: "Voxworks",
    tags: ["UX Design", "Real Estate Ai Powered Calling Agent", "Notion Case Study"],
    overlay: "rgba(0,0,0,0.3)",
    link: "https://app.notion.com/p/awesomaa1/Voxworks-AI-Calling-Dashboard-for-Real-Estate-21a44606a6a9809d9e44effb1b7c2488?pvs=23&assetsVersion=23.13.20260603.1354",
  },
  {
    number: "03",
    title: "Citea",
    tags: ["UX Design", "Small Business Management Dashboard", "Case Study"],
    overlay: "rgba(0,0,0,0.25)",
    link: "https://awesomaa1.notion.site/Citea-Small-Business-Management-19544606a6a980068bf9f7d0ac60d7b6",
  },
  {
    number: "04",
    title: "Mineral Mama",
    tags: ["Brand Identity", "Behance"],
    overlay: "rgba(0,0,0,0.33)",
    link: "https://www.behance.net/gallery/247909955/Mineral-Mama-Brand-Identity-Design",
  },
];

/* ── Timeline ──
 * Every move here is a big, slow-reading one (a dark curtain over a light page, a title
 * lift, a card gliding across the stage), so they all use the soft sine ease; the site's
 * steep curve turned each of them into a flash. The curtain and the title lift get a
 * full screen of scroll; the title lifts as the first card glides in (one gesture). */
const CURTAIN: [number, number] = [0.03, 0.12];
const TITLE = [0.08, 0.17];
const TS = [0.08, 0.3, 0.52, 0.74]; // card i starts entering
const D = 0.09; // one move

/* ── Figma spec (1920×1080 canvas) ── */
const ACTIVE_W = 1087.955;
const ACTIVE_H = 575;
const ACTIVE_Y = 368;
const SMALL_Y = 454;
const S = 762.514 / ACTIVE_W; // 0.7009 — same ratio for height, type, borders, padding…
const O = 0.69;

// slots a card passes through: 0 right (off) · 1 centre · 2 left · 3 far · 4 out
const SLOT_SCALE = [1, 1, S, S, S];
const SLOT_OPACITY = [0, 1, O, O, 0];
const SLOT_X_DESK = [1920, 416, -451.28, -1614.02, -2400];

/** keyframes for card i: one move per later card that arrives */
function cardKeys(i: number) {
  const keys: number[] = [];
  const slots: number[] = [];
  for (let j = 0; i + j < TS.length; j++) {
    keys.push(TS[i + j], TS[i + j] + D);
    slots.push(j, j + 1);
  }
  return { keys, slots };
}

/** Is card i the one in the centre at timeline value v? */
const isActive = (i: number, v: number) => v >= TS[i] + D * 0.5 && v < (TS[i + 1] ?? 2) + D * 0.5;

/* ───────────────────────── Card ───────────────────────── */

type Dim = {
  pad: string;
  titleH: string;
  titleSize: string;
  titleTrack: string;
  numSize: string;
  tagSize: string;
  border: number;
  padX: string;
  padY: string;
  gap: string;
  divider: string;
  numLeft: string;
  titleLeft: string;
};

const DESKTOP: Dim = {
  pad: "35.351px", titleH: "120.087px", titleSize: "72px", titleTrack: "-2.691px", numSize: "14px",
  tagSize: "16px", border: 0.721, padX: "62.045px", padY: "11.543px", gap: "20.922px", divider: "18.758px",
  numLeft: "15px", titleLeft: "45px",
};
const COMPACT: Dim = {
  pad: "16px", titleH: "clamp(52px,9svh,74px)", titleSize: "clamp(28px,min(9.4vw,6svh),50px)", titleTrack: "-0.04em",
  numSize: "11px", tagSize: "12px", border: 1, padX: "14px", padY: "10px", gap: "12px", divider: "14px",
  numLeft: "2px", titleLeft: "34px",
};

function Arrow({ size }: { size: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden style={{ width: size, height: size }}>
      <path d="M7 17L17 7M17 7H8.5M17 7V15.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}

function CardBody({
  i,
  textOpacity,
  imgX,
  imgLayer,
  d,
  sizes,
}: {
  i: number;
  textOpacity: P;
  imgX: P;
  /** the drifting cover gets its own layer while the card moves, so the card is never re-rastered per frame */
  imgLayer: MotionValue<string>;
  d: Dim;
  sizes: string;
}) {
  const project = projects[i];
  const m = WORK_MEDIA[i];
  return (
    <>
      <div className="absolute inset-0 overflow-hidden">
        {/* hover: a slow, small push-in; scroll: the cover drifts against the card */}
        <div className="absolute inset-0 transition-transform duration-[900ms] ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.035]">
          <motion.img
            src={m.src}
            srcSet={m.srcSet}
            sizes={sizes}
            alt=""
            className="absolute left-[-8%] top-0 h-full w-[116%] max-w-none object-cover"
            style={{ x: imgX, willChange: imgLayer }}
            decoding="async"
            draggable={false}
            {...({ fetchpriority: "low" } as Record<string, string>)}
          />
        </div>
        <div className="absolute inset-0" style={{ backgroundColor: project.overlay }} />
      </div>

      <div className="absolute bottom-0 left-0 flex w-full flex-col justify-end" style={{ padding: d.pad }}>
        <motion.div
          className="relative flex items-center"
          style={{ borderTop: `${d.border}px solid #8b8b8b`, borderBottom: `${d.border}px solid #8b8b8b`, height: d.titleH, opacity: textOpacity }}
        >
          <span className="absolute font-['Satoshi',sans-serif] font-normal" style={{ fontSize: d.numSize, left: d.numLeft }}>
            ({project.number})
          </span>
          <h3
            className="whitespace-nowrap font-['Satoshi',sans-serif] font-bold leading-[1]"
            style={{ fontSize: d.titleSize, letterSpacing: d.titleTrack, marginLeft: d.titleLeft }}
          >
            {project.title}
          </h3>
          <span className="ml-auto mr-[0.4em] opacity-70 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-[3px] group-hover:translate-x-[3px] group-hover:opacity-100 group-focus-visible:opacity-100">
            <Arrow size={`calc(${d.titleSize} * 0.55)`} />
          </span>
        </motion.div>

        <motion.div
          className="flex flex-wrap items-center font-['Satoshi',sans-serif] font-medium"
          style={{
            borderBottom: `${d.border}px solid #8b8b8b`,
            padding: `${d.padY} ${d.padX}`,
            columnGap: d.gap,
            rowGap: `calc(${d.gap} / 2)`,
            fontSize: d.tagSize,
            opacity: textOpacity,
          }}
        >
          {project.tags.map((tag, k) => (
            <span key={tag} className="flex items-center" style={{ gap: d.gap }}>
              {k > 0 && <span className="bg-white/50" style={{ width: 1, height: d.divider }} />}
              <span>{tag}</span>
            </span>
          ))}
        </motion.div>
      </div>
    </>
  );
}

/**
 * The card link. Only the centred card opens its case study; tapping a card
 * that is stepping back glides the page to that card's beat instead, and
 * cards that are off-screen leave the tab order.
 */
function CardLink({
  i,
  s,
  opacity,
  className,
  style,
  children,
}: {
  i: number;
  s: P;
  opacity: P;
  className: string;
  style: MotionStyle;
  children: ReactNode;
}) {
  const ref = useRef<HTMLAnchorElement>(null);
  useMotionValueEvent(opacity, "change", (v) => {
    const el = ref.current;
    if (!el) return;
    const gone = v < 0.05;
    if (gone !== (el.tabIndex === -1)) {
      el.tabIndex = gone ? -1 : 0;
      el.setAttribute("aria-hidden", String(gone));
    }
  });
  const onClick = (e: MouseEvent) => {
    if (isActive(i, s.get())) return;
    e.preventDefault();
    scroller.scrollTo(sectionY("work", SECTIONS.work.snaps[i + 1]), { duration: 1100 });
  };
  return (
    <motion.a
      ref={ref}
      href={projects[i].link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${projects[i].title} case study`}
      onClick={onClick}
      className={`group absolute block cursor-pointer overflow-clip text-white ${className}`}
      style={style}
    >
      {children}
    </motion.a>
  );
}

/* ───────────────────────── Desktop stage ───────────────────────── */

function DesktopCard({ i, s }: { i: number; s: P }) {
  const scale = useStageScale();
  const { keys, slots } = cardKeys(i);
  const x = useGlide(s, keys, slots.map((k) => SLOT_X_DESK[k]));
  const sc = useGlide(s, keys, slots.map((k) => SLOT_SCALE[k]));
  const y = useGlide(s, keys, slots.map((k) => (k >= 2 ? SMALL_Y : ACTIVE_Y)));
  const opacity = useGlide(s, keys, slots.map((k) => SLOT_OPACITY[k]));
  const textOpacity = useGlide(s, [TS[i] + D * 0.5, TS[i] + D], [0, 1]);
  const imgX = useTransform(x, [-2400, -1614.02, 416, 1920], [150, 100, 0, -100]);
  const promote = usePromote(s, TS[i] - 0.03, keys[keys.length - 1] + 0.01, "transform, opacity");
  const imgLayer = usePromote(s, TS[i] - 0.03, keys[keys.length - 1] + 0.01);

  return (
    <CardLink
      i={i}
      s={s}
      opacity={opacity}
      className="left-0 top-0"
      style={{ x, y, scale: sc, opacity, width: ACTIVE_W, height: ACTIVE_H, transformOrigin: "0 0", willChange: promote }}
    >
      <CardBody i={i} textOpacity={textOpacity} imgX={imgX} imgLayer={imgLayer} d={DESKTOP} sizes={`${Math.round(ACTIVE_W * 1.16 * scale)}px`} />
    </CardLink>
  );
}

function DeskTitle({ s, strong, weak }: { s: P; strong: string; weak: string }) {
  const y = useGlide(s, TITLE, [486, 142.7]);
  const scale = useGlide(s, TITLE, [1, 96 / 132]);
  return (
    <StageCanvas>
      <motion.div className="absolute left-0 top-0 flex w-full justify-center" style={{ y }}>
        <motion.div
          className="flex gap-[46px] whitespace-nowrap font-['Satoshi',sans-serif] text-[132px] font-black capitalize leading-[1.1] tracking-[-0.02em]"
          style={{ scale, transformOrigin: "50% 0" }}
        >
          <span style={{ color: strong }}>Selected</span>
          <span style={{ color: weak }}>Work</span>
        </motion.div>
      </motion.div>
    </StageCanvas>
  );
}

function WorkStage({ s }: { s: P }) {
  return (
    <>
      <DeskTitle s={s} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={s} range={CURTAIN} color="#030301" ease={easeSoft}>
        <DeskTitle s={s} strong="#fffff9" weak="#6f6f6c" />
      </Curtain>
      <StageCanvas>
        {projects.map((pr, i) => (
          <DesktopCard key={pr.number} i={i} s={s} />
        ))}
      </StageCanvas>
    </>
  );
}

/* ───────────────────────── Compact (phones / portrait / short landscape) ───────────────────────── */

const cardDims = (vw: number, vh: number) => {
  if (vw / vh >= 1) {
    // landscape phone: a landscape card under the title
    const ch = vh * 0.6;
    return { cw: Math.min(vw * 0.62, ch * 1.5), ch };
  }
  const ch = Math.min(vw * 1.08, vh * 0.58);
  return { cw: Math.min(vw * 0.84, ch * 0.78), ch };
};

function CompactCard({ i, s }: { i: number; s: P }) {
  const { w: vw, h: vh } = useViewport();
  const { cw, ch } = cardDims(vw, vh);
  const { keys, slots } = cardKeys(i);
  const slotX = (w: number, h: number) => {
    const d = cardDims(w, h);
    const xs = [w + 8, (w - d.cw) / 2, w * 0.05 - d.cw * S, -d.cw * S - w * 0.25, -d.cw - w * 0.3];
    return slots.map((k) => xs[k]);
  };
  const x = useKeyed(s, keys, slotX, easeSoft);
  const sc = useGlide(s, keys, slots.map((k) => SLOT_SCALE[k]));
  const opacity = useGlide(s, keys, slots.map((k) => SLOT_OPACITY[k]));
  const textOpacity = useGlide(s, [TS[i] + D * 0.5, TS[i] + D], [0, 1]);
  const imgX = useTransform(x, (v) => {
    const centre = (vw - cw) / 2;
    const lim = cw * 0.07;
    return Math.max(-lim, Math.min(lim, -(v - centre) * 0.08));
  });
  const promote = usePromote(s, TS[i] - 0.03, keys[keys.length - 1] + 0.01, "transform, opacity");
  const imgLayer = usePromote(s, TS[i] - 0.03, keys[keys.length - 1] + 0.01);

  return (
    <CardLink
      i={i}
      s={s}
      opacity={opacity}
      className="left-0 rounded-[10px]"
      style={{
        top: `calc(50% - ${ch / 2}px + ${Math.min(vh * 0.04, 32)}px)`,
        x,
        scale: sc,
        opacity,
        width: cw,
        height: ch,
        transformOrigin: "0 50%",
        willChange: promote,
      }}
    >
      <CardBody i={i} textOpacity={textOpacity} imgX={imgX} imgLayer={imgLayer} d={COMPACT} sizes={`${Math.round(cw * 1.16)}px`} />
    </CardLink>
  );
}

function CompactTitle({ s, strong, weak }: { s: P; strong: string; weak: string }) {
  const scale = useGlide(s, TITLE, [1, 0.72]);
  const y = useKeyed(s, TITLE, (_w, h) => [h * 0.42, Math.max(76, h * 0.1)], easeSoft);
  return (
    <motion.div className="absolute left-0 top-0 flex w-full justify-center" style={{ y }}>
      <motion.div
        className="flex gap-[0.3em] whitespace-nowrap font-['Satoshi',sans-serif] text-[min(11.5vw,8svh)] font-black capitalize leading-[1.1] tracking-[-0.03em]"
        style={{ scale, transformOrigin: "50% 0" }}
      >
        <span style={{ color: strong }}>Selected</span>
        <span style={{ color: weak }}>Work</span>
      </motion.div>
    </motion.div>
  );
}

function WorkCompact({ s }: { s: P }) {
  return (
    <>
      <CompactTitle s={s} strong="#2c2c2c" weak="#aeaeae" />
      <Curtain p={s} range={CURTAIN} color="#030301" ease={easeSoft}>
        <CompactTitle s={s} strong="#fffff9" weak="#6f6f6c" />
      </Curtain>
      <div className="absolute inset-x-0 top-0 h-[100svh]">
        {projects.map((pr, i) => (
          <CompactCard key={pr.number} i={i} s={s} />
        ))}
      </div>
    </>
  );
}

function WorkScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const s = useScene(t);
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
