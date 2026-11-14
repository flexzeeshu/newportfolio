import { useEffect, useState, type RefObject } from "react";
import { useMotionValue } from "motion/react";

/** Reference design canvas */
export const STAGE_W = 1920;
export const STAGE_H = 1080;

function read() {
  if (typeof window === "undefined") return { w: STAGE_W, h: STAGE_H };
  return { w: window.innerWidth, h: window.innerHeight };
}

/** Viewport size, updated at most once per frame while resizing. */
export function useViewport() {
  const [vp, setVp] = useState(read);
  useEffect(() => {
    let raf = 0;
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = read();
        setVp((p) => (p.w === next.w && p.h === next.h ? p : next));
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

/**
 * Scale for the 1920×1080 "pixel-perfect" stage.
 * mode "contain" letterboxes, "cover" fills (crops) the viewport.
 */
export function useStageScale(mode: "contain" | "cover" = "contain") {
  const { w, h } = useViewport();
  const sx = w / STAGE_W;
  const sy = h / STAGE_H;
  return mode === "contain" ? Math.min(sx, sy) : Math.max(sx, sy);
}

/** True below the tablet breakpoint — the sections swap to fluid layouts. */
export function useIsCompact(breakpoint = 900) {
  const { w, h } = useViewport();
  // portrait phones/tablets can't use the 16:9 stage meaningfully
  return w < breakpoint || w / h < 0.85;
}

/**
 * Scroll progress (0 → 1) of a tall section, as a plain motion value.
 *
 *  "full"   → 0 when the section's top reaches the viewport top, 1 when its
 *             bottom does (same as useScroll offset ["start start","end start"])
 *  "pinned" → 1 when the section's bottom reaches the viewport bottom, i.e. the
 *             sticky stage's travel only (offset ["start start","end end"])
 *
 * We deliberately don't use `useScroll`: Motion hands scroll-linked opacity /
 * transforms to the browser's native ScrollTimeline, whose range maths
 * disagrees with sticky stages here (and ignores Lenis-eased curves). Writing
 * one number per scroll event is cheap and always in sync with Lenis.
 */
export function useSectionProgress(ref: RefObject<HTMLElement | null>, kind: "full" | "pinned" = "full") {
  const progress = useMotionValue(0);

  useEffect(() => {
    let top = 0;
    let range = 1;

    const measure = () => {
      const el = ref.current;
      if (!el) return;
      let y = 0;
      let node: HTMLElement | null = el;
      while (node) {
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
      }
      top = y;
      range = Math.max(1, kind === "full" ? el.offsetHeight : el.offsetHeight - window.innerHeight);
    };
    const update = () => {
      const p = (window.scrollY - top) / range;
      progress.set(p < 0 ? 0 : p > 1 ? 1 : p);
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
    if (ref.current) ro.observe(ref.current);
    ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", onResize);
      ro.disconnect();
    };
  }, [ref, kind, progress]);

  return progress;
}
