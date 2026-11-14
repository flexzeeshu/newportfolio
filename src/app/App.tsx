import { useState, useEffect } from "react";
import { ReactLenis, useLenis } from "lenis/react";
import { AnimatePresence } from "motion/react";
import { NavBar } from "./components/NavBar";
import { HeroSequence } from "./components/HeroSequence";
import { WhoSequence } from "./components/WhoSequence";
import { ExpertiseSequence } from "./components/ExpertiseSequence";
import { WorkSequence } from "./components/WorkSequence";
import { ContactSequence } from "./components/ContactSequence";
import { SplashScreen } from "./components/SplashScreen";
import { figmaEase } from "../lib/utils";
import { scroller, sectionOffsets } from "../lib/scroller";

/**
 * Owns the ONE Lenis instance (provided by <ReactLenis root>), locks scroll
 * while the title sequence plays, and adds cinematic snap-scrolling on
 * ArrowDown / Space / PageDown (and the up equivalents).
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

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;

      const isDown = e.key === "ArrowDown" || (e.key === " " && !e.shiftKey) || e.key === "PageDown";
      const isUp = e.key === "ArrowUp" || (e.key === " " && e.shiftKey) || e.key === "PageUp";
      if (!isDown && !isUp) return;

      const vh = window.innerHeight;
      const o = sectionOffsets(vh);
      // Each snap point maps 1:1 to a Figma frame of the scroll choreography
      const who = o.about;
      const exp = o.expertise;
      const work = o.work;
      const contact = o.contact;
      const c209 = contact + 0.02 * 3 * vh;
      const c200 = contact + 0.25 * 3 * vh;
      const c202 = contact + 0.55 * 3 * vh;
      const c203 = contact + 0.88 * 3 * vh;
      const f146 = who + 1.92 * vh;

      const snaps = [
        0,
        who, f146, who + 2.72 * vh, who + 3.84 * vh, who + 4.64 * vh,
        who + 5.44 * vh, who + 6.24 * vh, who + 7.04 * vh, who + 7.52 * vh,
        exp, exp + 0.9 * vh, exp + 1.5 * vh, exp + 2.1 * vh, exp + 3.0 * vh,
        exp + 3.6 * vh, exp + 4.2 * vh, exp + 5.1 * vh,
        work + 1.1 * vh, work + 2.86 * vh, work + 4.62 * vh, work + 6.38 * vh,
        work + 8.14 * vh, work + 11 * vh,
        c209, c200, c202, c203,
      ];

      // dedupe points closer than 50px
      const sorted = [...snaps].sort((a, b) => a - b);
      const unique = sorted.reduce<number[]>((acc, v) => {
        if (!acc.length || v - acc[acc.length - 1] > 50) acc.push(v);
        return acc;
      }, []);

      const durationFor = (to: number) => {
        if (Math.abs(to - c209) < 10) return 1500;
        if (Math.abs(to - c200) < 10) return 1000;
        if (Math.abs(to - c202) < 10 || Math.abs(to - c203) < 10) return 1500;
        if (Math.abs(to - f146) < 10) return 1500;
        return 1200;
      };

      const y = window.scrollY;
      const target = isDown
        ? unique.find((s) => s > y + 20)
        : [...unique].reverse().find((s) => s < y - 20);
      if (target === undefined) return;

      e.preventDefault();
      scroller.scrollTo(target, { duration: durationFor(target), easing: figmaEase });
      if (isUp && target === 0) scroller.returnToHero();
    };

    window.addEventListener("keydown", handleKeyDown, { passive: false });
    return () => window.removeEventListener("keydown", handleKeyDown);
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
            smoothWheel: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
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
            <WorkSequence />
            <ContactSequence />
          </main>
        </ReactLenis>
      )}
    </>
  );
}
