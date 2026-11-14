import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { scroller, sectionOffsets } from "../../lib/scroller";

type Section = "index" | "about" | "work" | "contact";

const LINKS: { id: Section; label: string }[] = [
  { id: "index", label: "Index" },
  { id: "about", label: "About" },
  { id: "work", label: "Work" },
  { id: "contact", label: "Contact" },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function NavBar({ ready = true }: { ready?: boolean }) {
  const [active, setActive] = useState<Section>("index");
  const [hidden, setHidden] = useState(false);
  const [veil, setVeil] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const o = sectionOffsets();
      const y = window.scrollY;
      const t = 100;
      setActive(
        y < o.about - t ? "index" : y < o.work - t ? "about" : y < o.contact - t ? "work" : "contact"
      );
      // tuck away for the final contact frames (white background + its own footer)
      setHidden(y >= o.contact + 0.5 * 3 * window.innerHeight);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    update();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const go = (target: Section) => {
    if (busy.current) return;
    busy.current = true;
    setVeil(true); // brief dip to black so long jumps never show the scroll

    window.setTimeout(() => {
      const o = sectionOffsets();
      const y =
        target === "index"
          ? o.hero
          : target === "about"
            ? o.about + 2.7 * window.innerHeight
            : target === "work"
              ? o.work
              : o.contact;
      scroller.scrollTo(y, { immediate: true });
      if (target === "index") scroller.returnToHero();
      setVeil(false);
      window.setTimeout(() => (busy.current = false), 120);
    }, 320);
  };

  // lets other components (e.g. the footer) reuse the same veil + jump
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const onNav = (e: Event) => goRef.current((e as CustomEvent<Section>).detail);
    window.addEventListener("portfolio:navigate", onNav);
    return () => window.removeEventListener("portfolio:navigate", onNav);
  }, []);

  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[100] bg-[#030301]"
        initial={false}
        animate={{ opacity: veil ? 1 : 0 }}
        transition={{ duration: 0.32, ease: "easeInOut" }}
      />

      <motion.nav
        aria-label="Primary"
        initial={{ opacity: 0, transform: "translateY(-16px)" }}
        animate={{
          opacity: ready && !hidden ? 1 : 0,
          transform: ready && !hidden ? "translateY(0px)" : "translateY(-24px)",
        }}
        transition={{ duration: ready && !hidden ? 0.9 : 0.5, ease: EASE_OUT, delay: ready && !hidden ? 0.5 : 0 }}
        aria-hidden={!ready || hidden}
        className={cn(
          "pointer-events-none fixed left-0 top-0 z-50 w-full mix-blend-difference",
          (!ready || hidden) && "[&_button]:!pointer-events-none"
        )}
      >
        <div className="mx-auto flex w-full max-w-[1920px] items-center justify-between px-[clamp(20px,3.125vw,60px)] py-[clamp(20px,2.5vw,48px)]">
          <button
            type="button"
            aria-label="Back to top"
            onClick={() => go("index")}
            className="pointer-events-auto flex h-[clamp(26px,2.35vw,45px)] shrink-0 items-center text-[#fffff9] transition-transform duration-200 ease-out active:scale-95 hover:scale-105"
          >
            <svg viewBox="0 0 89 45" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-full w-auto">
              <g clipPath="url(#nav_logo_clip)">
                <path d="M88.5325 21.2003C88.65 32.9876 79.0757 42.7432 67.2884 42.8372C58.0634 42.9111 50.175 37.1517 47.0888 29.0282L55.6287 20.3641C55.6086 20.6462 55.5952 20.9383 55.5952 21.2271C55.5952 27.7689 61.0489 33.0379 67.6578 32.7323C73.5582 32.4603 78.347 27.6715 78.619 21.7712C78.9246 15.1622 73.6556 9.70846 67.1138 9.70846C65.4448 9.70846 63.8597 10.0611 62.4258 10.7025C60.2429 11.6764 58.8828 13.473 57.4019 15.3267C56.6396 16.2771 56.4515 16.66 55.1922 17.9864L46.3869 26.8521L42.3772 30.8887L37.8168 35.4794H37.8134C36.4299 37.1517 34.7944 38.6059 32.9642 39.7913C29.616 41.9573 25.6164 43.2167 21.3213 43.2167C9.54739 43.22 0 33.7566 0 22.0868C0 10.417 9.54739 0.950254 21.3246 0.950254C30.459 0.950254 38.25 6.64242 41.2858 14.6383L32.7493 23.5544L32.7325 22.4831V22.473C32.7425 22.2816 32.7493 22.0868 32.7493 21.892C32.7493 21.5932 32.7392 21.2976 32.7157 21.0055C32.2522 14.917 27.0571 10.1551 20.8041 10.3801C14.5511 10.6051 10.0007 15.4006 9.72537 21.3447C9.41978 27.9536 14.6888 33.4107 21.2306 33.4107C24.1556 33.4107 26.8287 32.3193 28.8605 30.5226C29.334 30.1029 29.7739 29.6461 30.1735 29.1525L32.7862 26.429L41.9843 16.8413C42.0649 17.1503 42.1388 17.4592 42.2026 17.7715L41.981 16.8447L50.1549 8.32824H50.1582L53.3351 5.01705L53.3418 5.01033C57.066 1.87712 61.8716 -0.00683594 67.1138 -0.00683594C78.8709 -0.00683594 88.4149 9.46667 88.5325 21.1935V21.2003Z" fill="currentColor" />
                <path d="M43.0081 45H33.4741L33.4473 43.2638L42.8536 34.1462L43.0081 45Z" fill="currentColor" />
                <path d="M44.7148 45H54.2522L54.2757 43.2638L44.8693 34.1462L44.7148 45Z" fill="currentColor" />
              </g>
              <defs>
                <clipPath id="nav_logo_clip">
                  <rect width="88.5325" height="45" fill="white" />
                </clipPath>
              </defs>
            </svg>
          </button>

          <ul className="pointer-events-auto flex items-center gap-[clamp(14px,4.2vw,80px)] font-['Satoshi',sans-serif] text-[clamp(11px,0.85vw,16px)] font-black uppercase tracking-wider text-[#fffff9] max-sm:text-[11px]">
            {LINKS.map(({ id, label }) => {
              const on = active === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go(id)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "group relative block py-2 transition-opacity duration-200 ease-out hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none",
                      on ? "opacity-100" : "opacity-55"
                    )}
                  >
                    {label}
                    {/* active marker: transform-only so it costs nothing */}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-0 bottom-0.5 h-px origin-left bg-current transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]",
                        on ? "scale-x-100" : "scale-x-0"
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </motion.nav>
    </>
  );
}
