import { AnimatePresence, motion, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useIsCompact, useStageScale, useViewport, STAGE_H, STAGE_W, type SectionTimeline } from "../../lib/hooks";
import { EASE_OUT, easeSoft, useGlide, useKeyed, useScene, usePromote } from "../../lib/motion";
import { Section, StageCanvas } from "./Stage";
import imgDesigner from "../../assets/767f8eb5ad21dcd3059a1544a2e4ba740673cd7b.webp";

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

const IMG_W = 2400; // optimized photo, natural size
const IMG_H = 1340;
const EMAIL = "oxama7287@gmail.com";
const cover = (w: number, h: number) => Math.max(w / IMG_W, h / IMG_H);

const SHRINK = [0.12, 0.45];
const SOCIALS = [
  { name: "Ig", label: "Instagram", url: "https://www.instagram.com/awesomaa1" },
  { name: "In", label: "LinkedIn", url: "https://www.linkedin.com/in/awesomaa1/" },
  { name: "Be", label: "Behance", url: "https://www.behance.net/awesomaa1" },
];

/** Where the photo card settles, in viewport px. */
function cardBox(vw: number, vh: number, compact: boolean): Box {
  if (!compact) {
    const s = Math.min(vw / STAGE_W, vh / STAGE_H);
    const w = 494 * s;
    const h = 561 * s;
    return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
  }
  if (vw / vh >= 1) {
    const h = vh * 0.62;
    const w = h / 1.12;
    return { x: Math.max(vw * 0.07, 24), y: (vh - h) / 2, w, h };
  }
  const h = Math.min(vw * 0.515, vh * 0.26);
  const w = h / 1.12;
  const cy = Math.max(h / 2 + 76, vh * 0.21);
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
  const counterX = useKeyed(s, k, (vw, vh) => [1, vw / box(vw, vh).w], easeSoft);
  const counterY = useKeyed(s, k, (vw, vh) => [1, vh / box(vw, vh).h], easeSoft);
  const photoScale = useKeyed(s, k, (vw, vh) => {
    const b = box(vw, vh);
    return [1, cover(b.w, b.h) / cover(vw, vh)];
  }, easeSoft);
  const shade = useGlide(s, [-0.4, 0, 0.3, 0.45], [0.35, 0.25, 0.25, 0]);
  const promote = usePromote(s, SHRINK[0] - 0.04, SHRINK[1] + 0.01);

  return (
    <motion.div className="absolute inset-0" style={{ x: tx, y: ty, scaleX: sx, scaleY: sy, willChange: promote }}>
      <div className="absolute inset-0 overflow-hidden">
        <motion.div className="absolute inset-0" style={{ scaleX: counterX, scaleY: counterY }}>
          <motion.img
            src={imgDesigner}
            alt="Muhammad Usama"
            decoding="async"
            draggable={false}
            className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2"
            style={{ width: `max(100%, calc(100vh * ${IMG_W / IMG_H}))`, height: "auto", scale: photoScale, willChange: promote }}
          />
        </motion.div>
        <motion.div className="absolute inset-0 bg-black" style={{ opacity: shade }} />
      </div>
    </motion.div>
  );
}

/* ───────────────────────── Shared pieces ───────────────────────── */

/** final-frame element k of a staggered wave (headline, CTA, socials, footer) */
function useWave(s: P, k: number) {
  const start = 0.4 + [0, 0.035, 0.06, 0.08][k];
  const keys = [start, start + 0.18];
  const opacity = useGlide(s, keys, [0, 1]);
  // not clickable while invisible (it sits over the photo during the intro)
  const pointerEvents = useTransform(opacity, (v) => (v > 0.6 ? "auto" : "none"));
  return { opacity, y: useGlide(s, keys, [32, 0]), pointerEvents };
}

function useIntro(s: P) {
  const keys = [-0.55, -0.05, 0.08, 0.2];
  return { opacity: useGlide(s, keys, [0, 1, 1, 0]), y: useGlide(s, keys, [28, 0, 0, -24]) };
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

function Socials({ className, linkClass }: { className: string; linkClass: string }) {
  return (
    <div className={className}>
      {SOCIALS.map((so) => (
        <a key={so.name} href={so.url} target="_blank" rel="noopener noreferrer" aria-label={so.label} className={`draw-line block ${linkClass}`}>
          {so.name}
        </a>
      ))}
    </div>
  );
}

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
        <button key={id} type="button" onClick={() => go(id)} className="nav-hit draw-line text-[#2c2c2c]">
          {label}
        </button>
      ))}
    </nav>
  );
}

const big = "font-['Satoshi',sans-serif] whitespace-nowrap font-black capitalize leading-[1.02] text-[#D6D6D3]";

/* ───────────────────────── Desktop ───────────────────────── */

function ContactStage({ s }: { s: P }) {
  const intro = useIntro(s);
  const w0 = useWave(s, 0);
  const w1 = useWave(s, 1);
  const w2 = useWave(s, 2);
  const w3 = useWave(s, 3);
  const scale = useStageScale();

  return (
    <>
      <PhotoWindow s={s} compact={false} />

      <StageCanvas>
        <motion.div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-between px-[96px]" style={intro}>
          <div className={`${big} flex-1 text-[118.172px] tracking-[-2.363px]`}>your go to</div>
          <div className={`${big} flex-1 text-right text-[118.172px] tracking-[-2.363px]`}>designer</div>
        </motion.div>

        <div className="absolute left-[330px] top-[420px] flex w-[351px] flex-col items-start">
          <motion.div className="mb-[40px] font-['Satoshi',sans-serif] text-[80px] font-black capitalize leading-[84%] tracking-[-1.6px]" style={w0}>
            <div className="text-[#8B8B8B]">Lets</div>
            <div className="text-[#8B8B8B]">Do Work</div>
            <div className="text-[#2C2C2C]">Together.</div>
          </motion.div>
          <motion.div className="w-full" style={w1}>
            <Cta className="w-[351px] p-5 text-[20px]" />
            <CopyEmail className="mt-4 text-[17px]" />
          </motion.div>
        </div>

        <motion.div className="absolute left-[1239px] top-[460px] flex w-[351px] flex-col items-start" style={w2}>
          <div className="mb-6 font-['Satoshi',sans-serif] text-[24px] font-medium capitalize tracking-[-0.461px] text-[#939393]">socials</div>
          <Socials
            className="flex gap-[17.57px]"
            linkClass="font-['Satoshi',sans-serif] text-[92.144px] font-bold leading-[92.144px] tracking-[-4.607px] text-[#2C2C2C]"
          />
        </motion.div>
      </StageCanvas>

      {/* footer pinned to the real viewport bottom, not the letterboxed stage */}
      <motion.div
        className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1920px] items-center justify-between pb-[max(clamp(20px,2.1vw,40px),env(safe-area-inset-bottom))] pl-[max(clamp(20px,5vw,96px),env(safe-area-inset-left))] pr-[max(clamp(20px,5vw,96px),env(safe-area-inset-right))] font-['Satoshi',sans-serif] font-medium text-[#2c2c2c]"
        style={{ ...w3, fontSize: `${Math.max(13, 20 * scale)}px` }}
      >
        <div>© 2026 AWESOMAA1. Design that moves brands forward.</div>
        <FooterNav className="flex gap-[clamp(28px,4.2vw,80px)]" />
      </motion.div>
    </>
  );
}

/* ───────────────────────── Compact ───────────────────────── */

function ContactCompact({ s }: { s: P }) {
  const { w: vw, h: vh } = useViewport();
  const land = vw / vh >= 1;
  const b = cardBox(vw, vh, true);
  const intro = useIntro(s);
  const w0 = useWave(s, 0);
  const w1 = useWave(s, 1);
  const w2 = useWave(s, 2);
  const w3 = useWave(s, 3);

  const pad = "pl-[max(clamp(22px,7vw,64px),env(safe-area-inset-left))] pr-[max(clamp(22px,7vw,64px),env(safe-area-inset-right))]";

  return (
    <>
      <PhotoWindow s={s} compact />

      <motion.div className={`pointer-events-none absolute inset-x-0 top-0 flex h-[100svh] flex-col items-start justify-center ${pad}`} style={intro}>
        <div className={`${big} text-[clamp(44px,min(14.5vw,12svh),160px)] tracking-[-0.04em]`}>your go to</div>
        <div className={`${big} self-end text-[clamp(44px,min(14.5vw,12svh),160px)] tracking-[-0.04em]`}>designer</div>
      </motion.div>

      <div
        className={`absolute top-0 flex h-[100svh] flex-col ${land ? "justify-center" : ""} pb-[max(20px,3svh,env(safe-area-inset-bottom))] ${pad}`}
        style={land ? { left: b.x + b.w, right: 0 } : { left: 0, right: 0, paddingTop: b.y + b.h + 22 }}
      >
        <motion.div className="font-['Satoshi',sans-serif] text-[clamp(34px,min(12.5vw,6.5svh),84px)] font-black capitalize leading-[0.92] tracking-[-0.03em]" style={w0}>
          <div className="text-[#8B8B8B]">Lets Do Work</div>
          <div className="text-[#2C2C2C]">Together.</div>
        </motion.div>

        <motion.div className="mt-[clamp(14px,2.6svh,28px)] w-full max-w-[420px]" style={w1}>
          <Cta className="w-full p-[clamp(14px,2.2svh,20px)] text-[clamp(16px,4.4vw,20px)]" />
          <CopyEmail className="mt-3 text-[14px]" />
        </motion.div>

        <motion.div className="mt-[clamp(14px,2.6svh,32px)]" style={w2}>
          <div className="mb-1 font-['Satoshi',sans-serif] text-[15px] font-medium capitalize text-[#939393]">socials</div>
          <Socials
            className="flex gap-4"
            linkClass="font-['Satoshi',sans-serif] text-[clamp(40px,min(15vw,7svh),88px)] font-bold leading-[1] tracking-[-0.05em] text-[#2C2C2C]"
          />
        </motion.div>

        <motion.div className={`flex flex-col gap-2 pt-4 font-['Satoshi',sans-serif] text-[13px] font-medium text-[#2c2c2c] ${land ? "" : "mt-auto"}`} style={w3}>
          <FooterNav className="flex gap-6" />
          <div className="opacity-70">© 2026 AWESOMAA1. Design that moves brands forward.</div>
        </motion.div>
      </div>
    </>
  );
}

function ContactScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const s = useScene(t);
  return compact ? <ContactCompact s={s} /> : <ContactStage s={s} />;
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
