import { useState, useEffect } from "react";
import { ReactLenis, useLenis } from "lenis/react";
import { AnimatePresence } from "motion/react";
import { NavBar } from "./components/NavBar";
import { HeroSequence } from "./components/HeroSequence";
import { WhoSequence } from "./components/WhoSequence";
import { ExpertiseSequence } from "./components/ExpertiseSequence";
import { StatementSequence } from "./components/StatementSequence";
import { WorkSequence } from "./components/WorkSequence";
import { ContactSequence } from "./components/ContactSequence";
import { SplashScreen } from "./components/SplashScreen";
import { easeInOut } from "../lib/motion";
import { stageHeight } from "../lib/hooks";
import { scroller } from "../lib/scroller";
import { snapPoints } from "../lib/sections";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Owns the ONE Lenis instance (provided by <ReactLenis root>), locks scroll
 * while the title sequence plays, and steps through the resting beats on
 * ArrowDown / Space / PageDown (and the up equivalents), Home and End.
 *
 * Rapid presses queue ahead from the in-flight target instead of restarting
 * from the current position, so holding the key glides through beats rather
 * than stuttering on one.
 */
function ScrollController({ enabled }: { enabled: boolean }) {
  const lenis = useLenis();

  useEffect(() => {
    if (!lenis) return;
    scroller.attach(lenis);
    return () => scroller.attach(null);
  }, [lenis]);

  useEffect(() => {
    if (!lenis) return;
    if (enabled) lenis.start();
    else lenis.stop();
  }, [lenis, enabled]);

  useEffect(() => {
    if (!enabled) return;
    let target: number | null = null;

    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;

      const down = e.key === "ArrowDown" || (e.key === " " && !e.shiftKey) || e.key === "PageDown";
      const up = e.key === "ArrowUp" || (e.key === " " && e.shiftKey) || e.key === "PageUp";
      const home = e.key === "Home";
      const end = e.key === "End";
      if (!down && !up && !home && !end) return;

      // beats closer than 50px are one beat
      const pts = snapPoints().reduce<number[]>((acc, v) => {
        if (!acc.length || v - acc[acc.length - 1] > 50) acc.push(v);
        return acc;
      }, []);
      const from = target ?? window.scrollY;
      const to = home
        ? 0
        : end
          ? pts[pts.length - 1]
          : down
            ? pts.find((s) => s > from + 20)
            : [...pts].reverse().find((s) => s < from - 20);
      if (to === undefined) return;

      e.preventDefault();
      const reduce = reducedMotion();
      const screens = Math.abs(to - window.scrollY) / stageHeight();
      // longer travel → longer glide, but never sluggish or endless
      const duration = Math.min(1900, Math.max(950, 650 + screens * 420));
      target = to;
      scroller.scrollTo(to, {
        duration,
        easing: easeInOut,
        immediate: reduce,
        onComplete: () => {
          if (target === to) target = null;
        },
      });
      if (to === 0) scroller.returnToHero();
    };

    // a wheel / touch takes over from a snap, so forget the queued target
    const release = () => (target = null);

    window.addEventListener("keydown", onKey, { passive: false });
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchstart", release, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchstart", release);
    };
  }, [enabled]);

  return null;
}

export default function App() {
  // `released` flips when the title sequence hands over to the hero.
  const [released, setReleased] = useState(false);
  // The page mounts behind the splash a couple of frames after first paint, so
  // its (heavy) first render + image decode happens while the title is still
  // writing itself — never in the middle of the reveal.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    let a = 0;
    let b = 0;
    a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => setMounted(true));
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, []);

  return (
    <>
      <AnimatePresence>
        {!released && <SplashScreen key="splash" onFinish={() => setReleased(true)} />}
      </AnimatePresence>

      {mounted && (
        <ReactLenis
          root
          options={{
            autoRaf: true,
            lerp: 0.09,
            smoothWheel: !reducedMotion(),
            wheelMultiplier: 1,
            syncTouch: false, // native momentum on touch devices — no fighting the OS
          }}
        >
          <ScrollController enabled={released} />
          <main className="relative min-h-screen bg-[#030301] selection:bg-white selection:text-black">
            <NavBar ready={released} />
            <HeroSequence play={released} />
            <WhoSequence />
            <ExpertiseSequence />
            <StatementSequence />
            <WorkSequence />
            <ContactSequence />
          </main>
        </ReactLenis>
      )}
    </>
  );
}
