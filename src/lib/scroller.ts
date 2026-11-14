import type Lenis from "lenis";

/**
 * One tiny module-level bridge between the single Lenis instance (owned by
 * App) and the components that need to drive it (NavBar, Hero replay).
 * Replaces the old `window.__scrollToSection` globals.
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
      return;
    }
    lenis.scrollTo(y, {
      duration: opts.duration !== undefined ? opts.duration / 1000 : 1.2,
      easing: opts.easing,
      immediate: opts.immediate,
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

/** Section start offsets in px for the current viewport (all sections are vh-based). */
export function sectionOffsets(vh = window.innerHeight) {
  return {
    hero: 0,
    about: 2.5 * vh,
    expertise: 10.5 * vh,
    work: 16.5 * vh,
    contact: 28.5 * vh,
  };
}
