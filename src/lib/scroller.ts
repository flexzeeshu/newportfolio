import type Lenis from "lenis";

/**
 * One tiny module-level bridge between the single Lenis instance (owned by
 * App) and the components that need to drive it (NavBar, keyboard snaps,
 * Hero replay, Work cards).
 */

type ScrollOpts = {
  duration?: number; // ms
  easing?: (t: number) => number;
  immediate?: boolean;
  onComplete?: () => void;
};

let lenis: Lenis | null = null;
let returnToHero: (() => void) | null = null;

export const scroller = {
  attach(instance: Lenis | null) {
    lenis = instance;
  },
  scrollTo(y: number, opts: ScrollOpts = {}) {
    if (!lenis) {
      window.scrollTo(0, y);
      opts.onComplete?.();
      return;
    }
    lenis.scrollTo(y, {
      duration: opts.duration !== undefined ? opts.duration / 1000 : 1.2,
      easing: opts.easing,
      immediate: opts.immediate,
      force: true,
      onComplete: opts.onComplete,
    });
  },
  setReturnToHero(fn: (() => void) | null) {
    returnToHero = fn;
  },
  returnToHero() {
    returnToHero?.();
  },
};
