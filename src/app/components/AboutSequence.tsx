import { motion, useTransform } from "motion/react";
import { useIsCompact, type SectionTimeline } from "../../lib/hooks";
import { expScreens, whoProgress } from "../../lib/sections";
import { Section } from "./Stage";
import { WhoScene } from "./WhoSequence";
import { ExpertiseScene, useRevealClock } from "./ExpertiseSequence";

/* ════════════════════════════════════════════════════════════════════
 * WHO I AM → THE STUFF I'M GOOD AT
 *
 * One pinned stage for both, so the portrait from Who's closing frame can
 * shrink straight into the Expertise headline. (As two sections, the second
 * would have to slide up over the first, and an element can't be handed
 * between two sticky stages without a jump.)
 *
 * Expertise is drawn on top and starts from an exact copy of Who's closing
 * frame, so the switch between the two layers is invisible. Each layer is
 * hidden while the other one is showing, so only one is ever painted.
 *
 * The hand-off between them is timed (a clock, not the scroll), so Expertise
 * also stays up while that clock is rewinding just above the closing frame.
 * ════════════════════════════════════════════════════════════════════ */

function AboutScene({ t }: { t: SectionTimeline }) {
  const compact = useIsCompact();
  const who = useTransform(t.progress, whoProgress);
  const e = useTransform(t.progress, expScreens);
  const c = useRevealClock(e);
  // the two layers overlap for a moment around the closing frame, where they look the same
  const expOn = (v: number, s: number) => v > 0.02 || s > 0;
  const whoShown = useTransform([e, c], ([v, s]: number[]) => (v > 0.06 || s > 0.05 ? "hidden" : "visible"));
  const expShown = useTransform([e, c], ([v, s]: number[]) => (expOn(v, s) ? "visible" : "hidden"));
  return (
    <>
      <motion.div className="absolute inset-0 bg-[#f9f9f9]" style={{ visibility: whoShown }}>
        <WhoScene p={who} compact={compact} />
      </motion.div>
      <motion.div className="absolute inset-0 bg-[#f9f9f9]" style={{ visibility: expShown }}>
        <ExpertiseScene e={e} c={c} compact={compact} />
      </motion.div>
    </>
  );
}

export function AboutSequence() {
  return (
    <Section id="about" className="bg-[#f9f9f9]">
      {(t) => <AboutScene t={t} />}
    </Section>
  );
}
