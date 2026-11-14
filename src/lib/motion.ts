import { cubicBezier, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useViewport } from "./hooks";

/* ════════════════════════════════════════════════════════════════════
 * Motion tokens — the only curves used on the site.
 *
 *   EASE      Figma "smart animate" ease-in-out. Every scroll-scrubbed
 *             move uses it, so a beat accelerates out of its hold and
 *             settles into the next one instead of moving at constant
 *             scroll speed.
 *   EASE_SOFT Ease-in-out sine. Peaks at ~1.6× linear speed where EASE peaks
 *             at ~2.9×, so a big reveal that crosses most of the screen
 *             (the light → dark flood) reads as a glide instead of a flash.
 *   EASE_OUT  Strong ease-out for anything that enters on its own
 *             (time-based reveals, hover/press feedback).
 * ════════════════════════════════════════════════════════════════════ */

export const EASE = [0.65, 0.03, 0.33, 0.97] as const;
export const EASE_SOFT = [0.37, 0, 0.63, 1] as const;
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export const easeInOut = cubicBezier(...EASE);
export const easeSoft = cubicBezier(...EASE_SOFT);
export const easeOut = cubicBezier(...EASE_OUT);

/** Ease every segment of a keyframed scroll map with `easeInOut`. */
export const eased = (keys: number[]) => ({ ease: keys.slice(1).map(() => easeInOut) });

/** Scroll-scrubbed keyframes, each segment eased in-out. */
export function useScrub<T extends number | string>(p: MotionValue<number>, keys: number[], vals: T[]) {
  return useTransform(p, keys, vals, eased(keys));
}

/** `useScrub` with the gentler `easeSoft`, for large, slow-reading moves. */
export function useGlide<T extends number | string>(p: MotionValue<number>, keys: number[], vals: T[]) {
  return useTransform(p, keys, vals, { ease: keys.slice(1).map(() => easeSoft) });
}

/** piecewise lookup with an optional per-segment ease */
export function lerpKeys(v: number, keys: number[], vals: number[], ease?: (t: number) => number) {
  const n = keys.length;
  if (v <= keys[0]) return vals[0];
  if (v >= keys[n - 1]) return vals[n - 1];
  for (let i = 0; i < n - 1; i++) {
    if (v <= keys[i + 1]) {
      let t = (v - keys[i]) / (keys[i + 1] - keys[i] || 1);
      if (ease) t = ease(t);
      return vals[i] + (vals[i + 1] - vals[i]) * t;
    }
  }
  return vals[n - 1];
}

/**
 * Keyframes whose values depend on the viewport (px layouts). `vals` is read
 * with the *current* viewport on every change, so nothing goes stale on
 * resize and the motion value is never re-created.
 */
export function useKeyed(
  p: MotionValue<number>,
  keys: number[],
  vals: (vw: number, vh: number) => number[],
  ease: ((t: number) => number) | undefined = easeInOut
) {
  const { w, h } = useViewport();
  const vp = useRef({ w, h });
  vp.current = { w, h };
  return useTransform(p, (v) => lerpKeys(v, keys, vals(vp.current.w, vp.current.h), ease));
}

/**
 * One continuous timeline for a section: -1 → 0 while it slides in over the
 * previous section, 0 → 1 while pinned. Lets a section start its entrance
 * during the seam instead of arriving as a blank page.
 */
export function useScene(t: { enter: MotionValue<number>; progress: MotionValue<number> }) {
  return useTransform([t.enter, t.progress], ([e, p]: number[]) => (e < 1 ? e - 1 : p));
}

/**
 * `will-change` only while a value is inside [from, to]. A layer is promoted a
 * little before its move starts (during a hold, so the one-off raster never
 * lands mid-motion) and released afterwards so idle sections hold no GPU
 * memory.
 */
export function usePromote(p: MotionValue<number>, from: number, to: number, what = "transform") {
  return useTransform(p, (v) => (v >= from && v <= to ? what : "auto"));
}
