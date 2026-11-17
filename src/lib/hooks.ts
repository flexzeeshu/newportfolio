import { useEffect, useState, type RefObject } from "react";
import { useMotionValue, type MotionValue } from "motion/react";

/** Reference design canvas */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

/* ────────────────────────────────────────────────────────────────────
 * Stable viewport height
 *
 * Every sticky stage is `100vh` tall, and on phones `100vh` is the *large*
 * viewport (URL bar collapsed). `innerHeight` is the *visible* height and
 * changes every time the URL bar slides in or out. Mixing the two put nav
 * jumps and snap points off by (lvh - svh) per screen of scroll, a whole
 * section by the end of the page. So all scroll maths reads the height of an
 * actual `100vh` box, which the URL bar never changes.
 * ──────────────────────────────────────────────────────────────────── */
let probe: HTMLDivElement | null = null;
export function stageHeight() {
  if (typeof document === "undefined") return STAGE_H;
  if (!probe) {
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;top:0;left:0;width:0;height:100vh;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
  }
  return probe.offsetHeight || window.innerHeight;
}

/**
 * The *small* viewport height (URL bar showing): what is guaranteed visible.
 * Layouts computed in px (not CSS `svh`) read this so nothing lands under the
 * browser chrome on phones. Equals `stageHeight()` on desktop.
 */
let smallProbe: HTMLDivElement | null = null;
export function smallHeight() {
  if (typeof document === "undefined") return STAGE_H;
  if (!smallProbe) {
    smallProbe = document.createElement("div");
    smallProbe.setAttribute("aria-hidden", "true");
    smallProbe.style.cssText = "position:absolute;top:0;left:0;width:0;height:100svh;visibility:hidden;pointer-events:none";
    document.body.appendChild(smallProbe);
  }
  return smallProbe.offsetHeight || stageHeight();
}

function read() {
  if (typeof window === "undefined") return { w: STAGE_W, h: STAGE_H, sh: STAGE_H };
  // clientWidth excludes the desktop scrollbar, so stages never overhang it
  return { w: document.documentElement.clientWidth || window.innerWidth, h: stageHeight(), sh: smallHeight() };
}

/**
 * Viewport size, updated at most once per frame while resizing. The URL bar
 * collapsing on a phone changes neither value, so it never re-renders.
 */
export function useViewport() {
  const [vp, setVp] = useState(read);
  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = read();
        setVp((p) => (p.w === next.w && p.h === next.h && p.sh === next.sh ? p : next));
      });
    };
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return vp;
}

/** Scale that fits the 1920×1080 stage inside the viewport (letterboxed). */
export function useStageScale() {
  const { w, h } = useViewport();
  return Math.min(w / STAGE_W, h / STAGE_H);
}

/**
 * Fluid "compact" layouts instead of the 16:9 stage when the stage would be
 * too small to read: narrow screens, portrait screens, short landscape
 * phones, and any screen where the letterboxed stage drops below 0.6 scale
 * (4:3 tablets in landscape, small laptop windows), where its smallest copy
 * would shrink to ~10px.
 */
export function useIsCompact() {
  const { w, h } = useViewport();
  return w < 900 || h < 520 || w / h < 0.85 || Math.min(w / STAGE_W, h / STAGE_H) < 0.6;
}

export type SectionTimeline = {
  /** 0 → 1 while the stage is pinned */
  progress: MotionValue<number>;
  /** 0 → 1 while the section slides in (its top: viewport bottom → top) */
  enter: MotionValue<number>;
  /** 0 → 1 while the next section covers it (its bottom: viewport bottom → top) */
  exit: MotionValue<number>;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Scroll timeline of one tall section with a sticky 100vh stage.
 *
 * Deliberately not `useScroll`: Motion hands scroll-linked opacity/transform
 * to a native ScrollTimeline whose ranges disagree with these sticky stages.
 * Writing three numbers per scroll event is cheap, and motion values that
 * don't change (every section that isn't on screen) notify nobody.
 *
 * Also decodes the section's images ~2 screens before it arrives, so the
 * first frame that shows them never waits on a decode.
 */
export function useSectionTimeline(ref: RefObject<HTMLElement | null>): SectionTimeline {
  const progress = useMotionValue(0);
  const enter = useMotionValue(0);
  const exit = useMotionValue(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let top = 0;
    let h = 1;
    let vh = 1;
    let warmed = false;

    const measure = () => {
      top = el.getBoundingClientRect().top + window.scrollY;
      h = el.offsetHeight;
      vh = stageHeight();
    };
    const update = () => {
      const y = window.scrollY;
      enter.set(clamp01((y - (top - vh)) / vh));
      progress.set(clamp01((y - top) / Math.max(1, h - vh)));
      exit.set(clamp01((y - (top + h - vh)) / vh));
      if (!warmed && top - y < vh * 3) {
        warmed = true;
        el.querySelectorAll("img").forEach((img) => img.decode?.().catch(() => {}));
      }
    };
    const onResize = () => {
      measure();
      update();
    };

    measure();
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", onResize);
    // fonts / images can shift layout after mount
    const ro = new ResizeObserver(onResize);
    ro.observe(el);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [ref, progress, enter, exit]);

  return { progress, enter, exit };
}
