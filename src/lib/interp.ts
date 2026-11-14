import { useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useViewport } from "./hooks";
import { figmaEase } from "./utils";

/** piecewise-linear lookup, optional per-segment easing */
export function lerpKeys(
  v: number,
  keys: number[],
  vals: number[],
  ease?: (t: number) => number
) {
  const n = keys.length;
  if (v <= keys[0]) return vals[0];
  if (v >= keys[n - 1]) return vals[n - 1];
  for (let i = 0; i < n - 1; i++) {
    if (v <= keys[i + 1]) {
      let t = (v - keys[i]) / (keys[i + 1] - keys[i]);
      if (ease) t = ease(t);
      return vals[i] + (vals[i + 1] - vals[i]) * t;
    }
  }
  return vals[n - 1];
}

export { figmaEase };

/**
 * A viewport-aware keyframed motion value. `vals` is called with the *current*
 * viewport so responsive px layouts never go stale, without re-creating the
 * motion value (and re-subscribing) on every resize.
 */
export function useKeyed(
  p: MotionValue<number>,
  keys: number[],
  vals: (vw: number, vh: number) => number[],
  ease?: (t: number) => number
) {
  const { w, h } = useViewport();
  const vp = useRef({ w, h });
  vp.current = { w, h };
  return useTransform(p, (v) => lerpKeys(v, keys, vals(vp.current.w, vp.current.h), ease));
}
