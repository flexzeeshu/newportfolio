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

  // The logo plays its journey once when the bar first arrives, then on every hover / focus / tap.
  const [logoPlay, setLogoPlay] = useState(false);
  const logoIntro = useRef(false);
  useEffect(() => {
    if (!shown || logoIntro.current) return;
    logoIntro.current = true;
    const t = setTimeout(() => setLogoPlay(true), 1100);
    return () => clearTimeout(t);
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
            onMouseEnter={() => setLogoPlay(true)}
            onFocus={() => setLogoPlay(true)}
            className="nav-hit pointer-events-auto flex h-[clamp(26px,2.35vw,45px)] shrink-0 items-center rounded-sm transition-transform duration-200 ease-out hover:scale-[1.04] active:scale-95"
          >
            {/*
             * The mark: a Z drawn as a user journey — the shape of a prototype connection. It starts at
             * a touch point (the dot), runs the Z, lands on an arrow. Built on one module (stroke 14),
             * one angle (30°: the arrow is equilateral, so its lower edge runs parallel to the diagonal),
             * and aligned edges (dot and lower-left corner share the left edge; arrow tip and upper-right
             * corner share the right). The dot and arrow are sized to weigh the same.
             * Motion (see .flow-logo in motion.css): tap — the dot presses and ripples; flow — a signal
             * runs the path; arrive — the arrow nudges forward.
             */}
            <svg
              viewBox="0 0 126.58 100"
              fill="currentColor"
              aria-hidden
              className={cn("flow-logo h-full w-auto overflow-visible", logoPlay && "is-playing")}
              onAnimationEnd={(e) => e.animationName === "flow-arrive" && setLogoPlay(false)}
            >
              <defs>
                <mask id="flow_logo_signal" maskUnits="userSpaceOnUse" x="-10" y="-10" width="150" height="120">
                  <rect x="-10" y="-10" width="150" height="120" fill="#fff" />
                  <path className="flow-signal" d="M32 16H119.58L7 81H93.67" fill="none" stroke="#000" strokeWidth={20} strokeLinejoin="round" />
                </mask>
              </defs>
              <circle className="flow-ripple" cx="16" cy="16" r="16" fill="none" stroke="currentColor" strokeWidth={3} />
              <path
                mask="url(#flow_logo_signal)"
                d="M30.39 9H119.58A7 7 0 0 1 123.08 22.06L33.12 74H94.17V88H7A7 7 0 0 1 3.5 74.94L93.46 23H30.39A16 16 0 1 1 30.39 9Z"
              />
              <circle className="flow-dot" cx="16" cy="16" r="16" />
              <path className="flow-arrow" d="M93.67 62L126.58 81L93.67 100Z" />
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
