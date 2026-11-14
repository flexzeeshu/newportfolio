import { motion, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { useRef, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { STAGE_H, STAGE_W, useSectionTimeline, useStageScale, type SectionTimeline } from "../../lib/hooks";
import { easeInOut, usePromote } from "../../lib/motion";
import { SECTIONS, type SectionId } from "../../lib/sections";

/* ════════════════════════════════════════════════════════════════════
 * Section shell
 *
 * A tall container with a sticky 100vh stage. Every timeline is authored
 * in *pinned* progress, so a section's last beat always completes while
 * it is held — nothing animates while scrolling off any more.
 *
 * The seam: the next section slides up OVER this one while this stage
 * drifts up at half speed and dims, like paper stacking. One transform +
 * one opacity on a promoted layer, promoted only around the seam.
 * ════════════════════════════════════════════════════════════════════ */

export function Section({
  id,
  className,
  children,
}: {
  id: SectionId;
  className?: string;
  children: (t: SectionTimeline) => ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const t = useSectionTimeline(ref);
  const reduce = useReducedMotion();
  const last = id === "contact";

  // drift down (= up at half speed relative to the page) while covered
  const y = useTransform(t.exit, [0, 1], ["0%", reduce ? "0%" : "50%"]);
  const dim = useTransform(t.exit, [0, 1], [0, 0.55]);
  // promote while nearly done → covered; a one-off raster during the hold
  const willChange = useTransform([t.progress, t.exit], ([p, e]: number[]) =>
    !last && p > 0.97 && e < 1 ? "transform" : "auto"
  );

  return (
    <section
      ref={ref}
      data-section={id}
      className={cn("relative", className)}
      style={{ height: `${SECTIONS[id].screens * 100}vh` }}
    >
      <motion.div
        className="sticky top-0 h-screen w-full overflow-hidden"
        style={last ? undefined : { y, willChange }}
      >
        {children(t)}
        {!last && (
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-[70] bg-black" style={{ opacity: dim }} />
        )}
      </motion.div>
    </section>
  );
}

/** The 1920×1080 design canvas, letterboxed and centred in the stage. */
export function StageCanvas({ children, className }: { children: ReactNode; className?: string }) {
  const scale = useStageScale();
  return (
    <div
      className={cn("absolute left-1/2 top-1/2 select-none", className)}
      style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
    >
      {children}
    </div>
  );
}

/**
 * Light → dark change as a rising curtain instead of a crossfade (a crossfade
 * passes through a muddy grey frame where nothing has contrast).
 * `children` is the inverted copy of whatever the curtain passes over; it is
 * counter-translated so it stays put while the edge sweeps across, which
 * makes the ink flip exactly at the curtain line.
 */
export function Curtain({
  p,
  range,
  color,
  ease = easeInOut,
  className,
  children,
}: {
  p: MotionValue<number>;
  range: [number, number];
  color: string;
  /** defaults to the site curve; pass `easeSoft` for a slower, gentler rise */
  ease?: (t: number) => number;
  className?: string;
  children?: ReactNode;
}) {
  const y = useTransform(p, range, ["100%", "0%"], { ease });
  const counter = useTransform(p, range, ["-100%", "0%"], { ease });
  const promote = usePromote(p, range[0] - 0.02, range[1] + 0.01);
  return (
    <motion.div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ y, willChange: promote, background: color }}
    >
      <motion.div className="absolute inset-0" style={{ y: counter, willChange: promote }}>
        {children}
      </motion.div>
    </motion.div>
  );
}
