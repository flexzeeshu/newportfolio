import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../lib/utils";
import { scroller } from "../../lib/scroller";
import { EASE_OUT } from "../../lib/motion";
import { NAV_TARGETS, contactPlay, navAt, sectionEl, sectionY, toneAt, type NavId, type Tone } from "../../lib/sections";

const LINKS: { id: NavId; label: string }[] = [
  { id: "index", label: "Home" },
  { id: "about", label: "About" },
  { id: "work", label: "Work" },
  { id: "contact", label: "Contact" },
];

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) =>
  new Promise<void>((r) => {
    const step = () => (--n <= 0 ? r() : requestAnimationFrame(step));
    requestAnimationFrame(step);
  });

/** Decode every image in an element (so a reveal never shows a half-decoded frame). */
const decodeIn = (el: Element | null) =>
  Promise.all([...(el?.querySelectorAll("img") ?? [])].map((i) => i.decode?.().catch(() => {})));

const VEIL_IN = 0.3;
const VEIL_OUT = 0.7;

/*
 * The nav used to sit on `mix-blend-difference`, which makes the compositor
 * re-blend the whole viewport under it every frame and turns illegible over
 * mid-grey frames. Now it reads the tone under its row from the scroll map
 * and swaps ink with a short colour transition (a few glyphs repaint, nothing
 * else).
 */
export function NavBar({ ready = true }: { ready?: boolean }) {
  const [active, setActive] = useState<NavId>("index");
  const [hidden, setHidden] = useState(false);
  const [tone, setTone] = useState<Tone>("dark");
  const [veil, setVeil] = useState(false);
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const navRef = useRef<HTMLElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const row = (navRef.current?.offsetHeight ?? 80) / 2;
      setActive(navAt(y));
      setTone(toneAt(y, row));
      // tuck away for the final contact frame (it carries its own footer nav)
      // (the final frame arrives on a timer, not the scroll: see `contactPlay`)
      // (below 768px the bar is just the logo and the menu button: it stays, so the menu is always reachable)
      setHidden(y >= sectionY("contact") - 1 && contactPlay.at >= 0.42 && window.innerWidth >= 768);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    window.addEventListener("portfolio:contact", onScroll);
    // the Expertise and Selected Work openings turn the page black on a timer too
    window.addEventListener("portfolio:expertise", onScroll);
    window.addEventListener("portfolio:work", onScroll);
    update();
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("portfolio:contact", onScroll);
      window.removeEventListener("portfolio:expertise", onScroll);
      window.removeEventListener("portfolio:work", onScroll);
    };
  }, []);

  const go = async (target: NavId) => {
    if (busy.current) return;
    busy.current = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // dip to black so a long jump never shows the page racing past
    setVeil(true);
    await wait(reduce ? 0 : VEIL_IN * 1000);
    const [id, p] = NAV_TARGETS[target];
    scroller.scrollTo(sectionY(id, p), { immediate: true });
    if (target === "index") scroller.returnToHero();
    // reveal a finished frame: destination images decoded, two frames painted
    await Promise.race([decodeIn(sectionEl(id)), wait(450)]);
    await frames(2);
    setVeil(false);
    busy.current = false;
  };

  // lets other components (the footer) reuse the same veil + jump
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const onNav = (e: Event) => goRef.current((e as CustomEvent<NavId>).detail);
    window.addEventListener("portfolio:navigate", onNav);
    return () => window.removeEventListener("portfolio:navigate", onNav);
  }, []);

  const shown = ready && !hidden;

  // The small-screen menu: scroll is held while it is open, Escape closes it, and it
  // closes itself when the screen grows past the point where the full nav is shown.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        burgerRef.current?.focus();
      }
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onMq = () => mq.matches && setOpen(false);
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onMq);
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onMq);
    };
  }, [open]);
  useEffect(() => {
    if (!shown) setOpen(false);
  }, [shown]);

  const pick = (id: NavId) => {
    setOpen(false);
    // let the menu start closing under the veil's dip, then jump
    go(id);
  };

  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[100] bg-[#030301]"
        initial={false}
        animate={{ opacity: veil ? 1 : 0 }}
        transition={{ duration: veil ? VEIL_IN : VEIL_OUT, ease: EASE_OUT }}
      />

      {/* Menu panel. Not inside the nav: the nav carries a transform, which would make this "fixed" panel relative to it. */}
      <AnimatePresence>
        {open && (
          <motion.div
            id="site-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            data-lenis-prevent
            className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0b0b0a] pb-[max(clamp(10px,1.6svh,18px),env(safe-area-inset-bottom))] pl-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-left))] pr-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-right))] pt-[calc(max(clamp(18px,2.5vw,48px),env(safe-area-inset-top)+10px)+clamp(52px,6.2vw,60px))] text-[#fffff9]"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)", transition: { duration: 0.45, ease: EASE_OUT } }}
            transition={{ duration: 0.6, ease: EASE_OUT }}
          >
            {/* four ruled rows that share the height: a hairline above each, one under the last */}
            <ul className="m-0 flex list-none flex-col p-0 font-['Satoshi',sans-serif] [--t:clamp(38px,min(13vw,8.5svh),104px)]">
              {LINKS.map(({ id, label }, i) => (
                <li key={id} className="relative flex h-[calc(var(--t)*1.9)] shrink-0">
                  <motion.span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-px origin-left bg-[#fffff9]/[0.16]"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1, transition: { duration: 0.9, ease: EASE_OUT, delay: 0.1 + i * 0.07 } }}
                  />
                  {i === LINKS.length - 1 && (
                    <motion.span
                      aria-hidden
                      className="absolute inset-x-0 bottom-0 h-px origin-left bg-[#fffff9]/[0.16]"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1, transition: { duration: 0.9, ease: EASE_OUT, delay: 0.1 + LINKS.length * 0.07 } }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => pick(id)}
                    aria-current={active === id ? "page" : undefined}
                    className="group relative flex h-full w-full items-end overflow-hidden pb-[calc(var(--t)*0.48)] text-left"
                  >
                    <motion.span
                      className="flex w-full items-end"
                      initial={{ y: "110%" }}
                      animate={{ y: "0%", transition: { duration: 0.8, ease: EASE_OUT, delay: 0.18 + i * 0.07 } }}
                      exit={{ y: "110%", transition: { duration: 0.25 } }}
                    >
                      <span className="w-[clamp(30px,9vw,72px)] shrink-0 pb-[calc(var(--t)*0.09-0.2em)] text-[clamp(11px,3vw,13px)] font-medium leading-none tabular-nums tracking-[0.04em] opacity-55">
                        0{i + 1}
                      </span>
                      <span
                        className={cn(
                          "block text-[length:var(--t)] font-black capitalize leading-[0.95] tracking-[-0.035em] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)] group-focus-visible:translate-x-[0.06em] group-focus-visible:opacity-100 [@media(hover:hover)]:group-hover:translate-x-[0.08em] [@media(hover:hover)]:group-hover:opacity-100",
                          active === id ? "opacity-100" : "opacity-65"
                        )}
                      >
                        {label}
                      </span>
                    </motion.span>
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.nav
        ref={navRef}
        aria-label="Primary"
        data-tone={tone}
        initial={{ opacity: 0, transform: "translateY(-16px)" }}
        animate={{ opacity: shown ? 1 : 0, transform: shown ? "translateY(0px)" : "translateY(-20px)" }}
        transition={{ duration: shown ? 0.9 : 0.35, ease: EASE_OUT, delay: shown && active === "index" ? 0.5 : 0 }}
        aria-hidden={!shown}
        // React 18 has no `inert` prop; the attribute keeps hidden links out of the tab order
        {...(!shown ? { inert: "" } : {})}
        className={cn(
          "pointer-events-none fixed left-0 top-0 z-50 w-full transition-colors duration-300 ease-out",
          // over the open menu the ink is always light, whatever page is behind it
          tone === "light" && !open ? "text-[#030301]" : "text-[#fffff9]"
        )}
      >
        <div className="mx-auto flex w-full max-w-[1920px] items-center justify-between pb-[clamp(16px,2vw,40px)] pl-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-left))] pr-[max(clamp(20px,3.125vw,60px),env(safe-area-inset-right))] pt-[max(clamp(18px,2.5vw,48px),calc(env(safe-area-inset-top)+10px))]">
          <button
            type="button"
            aria-label="Back to top"
            onClick={() => go("index")}
            className="nav-hit pointer-events-auto flex h-[clamp(26px,2.35vw,45px)] shrink-0 items-center rounded-sm transition-transform duration-200 ease-out hover:scale-[1.04] active:scale-95"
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

          {/* type sits on the buttons themselves: the theme's base button style (16px / 500) beat anything inherited from here */}
          <ul className="pointer-events-auto hidden items-center gap-[clamp(14px,1.5vw,28px)] font-['Satoshi',sans-serif] md:flex">
            {LINKS.map(({ id, label }) => {
              const on = active === id;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => go(id)}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "nav-hit group relative block rounded-sm py-2 text-[clamp(14px,1.2vw,20px)] leading-none tracking-[0.005em] transition-opacity duration-200 ease-out hover:opacity-100",
                      on ? "font-bold opacity-100" : "font-normal opacity-60"
                    )}
                  >
                    <span className="nav-label" data-label={label}>
                      {label}
                    </span>
                    {/* active marker: transform-only; previews at a third on hover */}
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-x-0 -bottom-0.5 h-[1.5px] origin-left bg-current transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]",
                        on ? "scale-x-100" : "scale-x-0 group-hover:scale-x-[0.35]"
                      )}
                    />
                  </button>
                </li>
              );
            })}
          </ul>

          {/* below 768px the four links live in the menu */}
          <button
            ref={burgerRef}
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => setOpen((o) => !o)}
            className="nav-hit pointer-events-auto relative -mr-2 flex h-11 w-11 items-center justify-center rounded-sm md:hidden"
          >
            <motion.span
              aria-hidden
              className="absolute left-1/2 top-1/2 -ml-[11px] -mt-[1px] block h-[2px] w-[22px] rounded-full bg-current"
              initial={false}
              animate={{ y: open ? 0 : -4, rotate: open ? 45 : 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
            />
            <motion.span
              aria-hidden
              className="absolute left-1/2 top-1/2 -ml-[11px] -mt-[1px] block h-[2px] w-[22px] rounded-full bg-current"
              initial={false}
              animate={{ y: open ? 0 : 4, rotate: open ? -45 : 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
            />
          </button>
        </div>
      </motion.nav>
    </>
  );
}
