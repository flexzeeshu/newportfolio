import { useEffect, useRef } from "react";
import { motion, usePresence, useReducedMotion } from "motion/react";
import { cubicBezier } from "../../lib/utils";

interface SplashScreenProps {
  onFinish: () => void;
}

/* ════════════════════════════════════════════════════════════════════
 * "PORTFOLIO" — TITLE SEQUENCE
 *
 *  Act I   WRITE      Fine dust streams in from the left in laminar
 *                     lines and lands on the outline of the word,
 *                     left → right, like it is being written.
 *  Act II  RESOLVE    The crisp Satoshi lettering is revealed behind
 *                     the writing front through a feathered wipe; the
 *                     dust that built it disappears underneath.
 *  Act III RELEASE    On exit the word disintegrates left → right in a
 *                     gust, over the hero that is already growing.
 *
 *  Everything is a pure function of time (no integration), so frame-rate
 *  never changes the choreography. Warm white on black only — no glow,
 *  no colour, no bloom.
 * ════════════════════════════════════════════════════════════════════ */

const WORD = "Portfolio";
const INK = "255,255,249"; // #fffff9 — same ink as the rest of the site
const FONT = "Satoshi, sans-serif";

// Timeline (seconds)
const CRISP_START = 1.35; // crisp text begins to be revealed
const CRISP_SPAN = 0.85; // …and is fully revealed this much later
const FEATHER = 0.14; // soft edge of the wipe (fraction of word width)
const HOLD_END = 2.7; // hero starts here (onFinish)
const RELEASE_SPAN = 0.55; // wipe speed of the disintegration
const RELEASE_TOTAL = 1.4; // safe to unmount after this

/* ── Easing: baked once into lookup tables (cheap per-particle) ── */
const LUT_N = 256;
const bake = (f: (t: number) => number) => {
  const a = new Float32Array(LUT_N + 1);
  for (let i = 0; i <= LUT_N; i++) a[i] = f(i / LUT_N);
  return a;
};
const EASE_OUT = bake(cubicBezier(0.23, 1, 0.32, 1)); // strong ease-out
const sample = (lut: Float32Array, p: number) => {
  const x = p * LUT_N;
  const i = x | 0;
  return i >= LUT_N ? lut[LUT_N] : lut[i] + (lut[i + 1] - lut[i]) * (x - i);
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Small deterministic PRNG so the pattern is identical every load / resize
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── Layout: one number decides everything ── */
function fontSizeFor(vw: number) {
  const pad = vw >= 640 ? 120 : 48;
  return Math.min((vw - pad) / 5.9, 300);
}

type Scene = {
  W: number;
  H: number;
  dpr: number;
  // crisp text bitmap + its placement
  text: HTMLCanvasElement;
  tmp: HTMLCanvasElement;
  left: number;
  top: number;
  bw: number;
  bh: number;
  // particles
  n: number;
  tx: Float32Array;
  ty: Float32Array;
  sx: Float32Array;
  sy: Float32Array;
  dl: Float32Array; // assemble delay
  du: Float32Array; // assemble duration
  sd: Float32Array; // seed 0..1
  rx: Float32Array; // random for release
  ry: Float32Array;
  dd: Float32Array; // release delay
  ddu: Float32Array; // release duration
  sz: Float32Array;
  dust: Uint8Array; // 1 = ambient dust that never becomes text
};

function buildScene(W: number, H: number, dpr: number): Scene {
  const fontPx = fontSizeFor(W);
  const font = `900 ${fontPx}px ${FONT}`;
  const spacing = -0.03 * fontPx;
  const pad = Math.ceil(fontPx * 0.12);

  const setup = (c: CanvasRenderingContext2D) => {
    c.font = font;
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    // Native letter-spacing keeps real pair kerning (Chrome/Edge/Firefox/Safari 17+)
    if ("letterSpacing" in c) (c as any).letterSpacing = `${spacing}px`;
  };

  // measure
  const m = document.createElement("canvas").getContext("2d")!;
  setup(m);
  const mt = m.measureText(WORD);
  const ascent = Math.ceil(mt.actualBoundingBoxAscent);
  const descent = Math.ceil(mt.actualBoundingBoxDescent);
  const bw = Math.ceil(mt.width) + pad * 2;
  const bh = ascent + descent + pad * 2;

  // crisp bitmap at device resolution
  const text = document.createElement("canvas");
  text.width = Math.ceil(bw * dpr);
  text.height = Math.ceil(bh * dpr);
  const tc = text.getContext("2d")!;
  tc.scale(dpr, dpr);
  setup(tc);
  tc.fillStyle = `rgb(${INK})`;
  tc.fillText(WORD, pad, pad + ascent);

  const tmp = document.createElement("canvas");
  tmp.width = text.width;
  tmp.height = text.height;

  const left = Math.round((W - bw) / 2);
  const top = Math.round((H - (ascent + descent)) / 2 - pad);

  // sample the glyphs at 1x to get particle targets
  const probe = document.createElement("canvas");
  probe.width = bw;
  probe.height = bh;
  const pc = probe.getContext("2d", { willReadFrequently: true })!;
  setup(pc);
  pc.fillStyle = "#fff";
  pc.fillText(WORD, pad, pad + ascent);
  const data = pc.getImageData(0, 0, bw, bh).data;
  const solid = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < bw && y < bh && data[(y * bw + x) * 4 + 3] > 140;

  const rnd = mulberry32(0xc0ffee);
  const step = Math.max(2, Math.round(fontPx / 90));
  const erode = Math.max(1, Math.round(step / 2));

  const tx: number[] = [];
  const ty: number[] = [];
  for (let y = 0; y < bh; y += step) {
    for (let x = 0; x < bw; x += step) {
      // jitter inside the cell so the dust never reads as a grid
      const px = Math.min(bw - 1, Math.floor(x + rnd() * step));
      const py = Math.min(bh - 1, Math.floor(y + rnd() * step));
      // keep only interior points → no fuzz outside the crisp edge
      if (
        solid(px, py) &&
        solid(px - erode, py) &&
        solid(px + erode, py) &&
        solid(px, py - erode) &&
        solid(px, py + erode)
      ) {
        tx.push(left + px);
        ty.push(top + py);
      }
    }
  }

  const textN = tx.length;
  const dustN = Math.round(textN * 0.07);
  const n = textN + dustN;

  const A = (len = n) => new Float32Array(len);
  const s: Scene = {
    W, H, dpr, text, tmp, left, top, bw, bh, n,
    tx: A(), ty: A(), sx: A(), sy: A(), dl: A(), du: A(), sd: A(),
    rx: A(), ry: A(), dd: A(), ddu: A(), sz: A(), dust: new Uint8Array(n),
  };

  const base = Math.max(0.75, Math.min(1.5, fontPx / 190));
  const classes = [0.9, 1.2, 1.6, 2.2];
  const cum = [0.42, 0.72, 0.92, 1];

  for (let i = 0; i < n; i++) {
    const isDust = i >= textN;
    s.dust[i] = isDust ? 1 : 0;
    s.sd[i] = rnd();
    s.rx[i] = rnd();
    s.ry[i] = rnd();

    let nx: number;
    if (!isDust) {
      s.tx[i] = tx[i];
      s.ty[i] = ty[i];
      nx = clamp01((tx[i] - left - pad) / (bw - pad * 2));
      // WRITE: wavefront left → right, with a little scatter
      s.dl[i] = nx * 0.8 + rnd() * 0.15;
      s.du[i] = 0.75 + rnd() * 0.4;
    } else {
      // ambient dust: drifts through the frame around the word, never settles
      s.tx[i] = left + rnd() * bw;
      s.ty[i] = H / 2 + (rnd() - 0.5) * Math.min(H * 0.7, bh * 1.8);
      nx = rnd();
      s.dl[i] = rnd() * 1.0;
      s.du[i] = 0.9 + rnd() * 0.5;
    }

    // Streams enter from the left in coherent bands (flow-field feel),
    // not an explosion from a point.
    const reach = W * (0.22 + rnd() * rnd() * 0.6);
    s.sx[i] = s.tx[i] - reach;
    s.sy[i] =
      s.ty[i] +
      Math.sin(s.tx[i] * 0.006 + s.sd[i] * 6.283) * H * 0.1 +
      (rnd() - 0.5) * H * 0.22;

    // RELEASE: gust sweeps left → right
    s.dd[i] = nx * RELEASE_SPAN + rnd() * 0.12;
    s.ddu[i] = 0.65 + rnd() * 0.5;

    const r = rnd();
    let k = 0;
    while (r > cum[k]) k++;
    s.sz[i] = classes[k] * base;
  }

  return s;
}

/* Draw the crisp bitmap through a horizontal feathered alpha ramp.
 * mode "in": visible to the left of the front (write).
 * mode "out": visible to the right of the front (release). */
function drawCrisp(
  ctx: CanvasRenderingContext2D,
  s: Scene,
  front: number,
  mode: "in" | "out"
) {
  const lo = -FEATHER;
  const hi = 1 + FEATHER;
  if (mode === "in") {
    if (front <= 0) return;
    if (front >= hi) {
      ctx.drawImage(s.text, s.left, s.top, s.bw, s.bh);
      return;
    }
  } else {
    if (front >= hi) return;
    if (front <= lo) {
      ctx.drawImage(s.text, s.left, s.top, s.bw, s.bh);
      return;
    }
  }

  const t = s.tmp.getContext("2d")!;
  t.globalCompositeOperation = "copy";
  t.drawImage(s.text, 0, 0);
  t.globalCompositeOperation = "destination-in";
  const g = t.createLinearGradient(0, 0, s.tmp.width, 0);
  const a = clamp01(front - FEATHER);
  const b = clamp01(front);
  if (mode === "in") {
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(a, "rgba(0,0,0,1)");
    g.addColorStop(b, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0)");
  } else {
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(b, "rgba(0,0,0,0)");
    g.addColorStop(clamp01(front + FEATHER), "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,1)");
  }
  t.fillStyle = g;
  t.fillRect(0, 0, s.tmp.width, s.tmp.height);
  t.globalCompositeOperation = "source-over";
  ctx.drawImage(s.tmp, s.left, s.top, s.bw, s.bh);
}

function render(
  ctx: CanvasRenderingContext2D,
  s: Scene,
  t: number, // seconds since start
  te: number, // seconds since release began (-1 = not yet)
  reduce: boolean
) {
  const { W, H, dpr } = s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  // Slow camera pull-back: the whole title settles from 105% → 100%
  const cam = 1 + 0.05 * (1 - sample(EASE_OUT, clamp01(t / 3.4)));
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam, cam);
  ctx.translate(-W / 2, -H / 2);

  if (reduce) {
    // Gentler variant: no travelling particles, just a fade
    const a = te >= 0 ? 1 - clamp01(te / 0.4) : clamp01((t - 0.1) / 0.5);
    ctx.globalAlpha = a;
    ctx.drawImage(s.text, s.left, s.top, s.bw, s.bh);
    ctx.globalAlpha = 1;
    return;
  }

  const releasing = te >= 0;
  const gust = Math.max(0.55, W / 1440);
  ctx.fillStyle = `rgb(${INK})`;

  for (let i = 0; i < s.n; i++) {
    const isDust = s.dust[i] === 1;
    const size = s.sz[i];
    let x: number, y: number, a: number, streak = 0;

    if (!releasing) {
      const d = s.dl[i];
      if (t < d) continue;
      const p = clamp01((t - d) / s.du[i]);
      if (isDust && p >= 1) continue;
      const e = sample(EASE_OUT, p);
      const tx = s.tx[i], ty = s.ty[i];
      if (p < 1) {
        const wob = 1 - e;
        x = s.sx[i] + (tx - s.sx[i]) * e + Math.sin(s.sd[i] * 37 + p * 6.3) * 16 * wob * wob;
        y = s.sy[i] + (ty - s.sy[i]) * e + Math.cos(s.sd[i] * 23 + p * 5.1) * 10 * wob * wob;
        // velocity streak: long while fast, gone as it settles (free motion blur)
        streak = Math.min(80, (tx - s.sx[i]) * wob * wob * 0.07);
      } else {
        x = tx;
        y = ty;
      }
      a = isDust ? Math.sin(Math.PI * p) * 0.55 : Math.min(1, p * 5);
    } else {
      if (isDust) continue;
      const q = clamp01((te - s.dd[i]) / s.ddu[i]);
      if (q <= 0) {
        x = s.tx[i];
        y = s.ty[i];
        a = 1;
      } else {
        const ei = Math.pow(q, 2.2); // gust accelerates
        const dx = (140 + s.rx[i] * 560) * gust * ei;
        const dy =
          ((s.ry[i] - 0.5) * 170 + Math.sin(s.sd[i] * 29 + q * 5) * 36) * gust * ei;
        x = s.tx[i] + dx;
        y = s.ty[i] + dy;
        streak = dx * 0.1;
        a = 1 - Math.pow(q, 1.6);
      }
    }

    if (a < 0.02) continue;
    ctx.globalAlpha = a;
    ctx.fillRect(x - streak, y, streak + size, size);
  }
  ctx.globalAlpha = 1;

  // Crisp lettering sits on top of the dust that built it
  if (!releasing) {
    drawCrisp(ctx, s, ((t - CRISP_START) / CRISP_SPAN) * (1 + FEATHER), "in");
  } else {
    const f = -FEATHER + (te / RELEASE_SPAN) * (1 + FEATHER);
    drawCrisp(ctx, s, f, "out");
  }
}

export function SplashScreen({ onFinish }: SplashScreenProps) {
  const reduce = useReducedMotion() ?? false;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isPresent, safeToRemove] = usePresence();

  // Latest values for the long-lived animation loop
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const safeRef = useRef(safeToRemove);
  safeRef.current = safeToRemove;
  const releaseAt = useRef<number | null>(null);

  // The parent unmounting us (isPresent → false) is the cue to release
  useEffect(() => {
    if (!isPresent && releaseAt.current === null) releaseAt.current = performance.now();
  }, [isPresent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let scene: Scene | null = null;
    let raf = 0;
    let cancelled = false;
    let finished = false;
    let removed = false;
    let start = 0;

    const layout = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = window.innerWidth;
      const H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      scene = buildScene(W, H, dpr);
    };

    const frame = (now: number) => {
      if (cancelled || !scene) return;
      const t = (now - start) / 1000;
      const te = releaseAt.current === null ? -1 : (now - releaseAt.current) / 1000;
      render(ctx, scene, t, te, reduce);

      if (!finished && t >= (reduce ? 1.4 : HOLD_END)) {
        finished = true;
        onFinishRef.current();
      }
      if (te >= (reduce ? 0.45 : RELEASE_TOTAL)) {
        if (!removed) {
          removed = true;
          safeRef.current?.();
        }
        return;
      }
      raf = requestAnimationFrame(frame);
    };

    const go = () => {
      if (cancelled || scene) return;
      layout();
      start = performance.now();
      raf = requestAnimationFrame(frame);
    };

    // Wait for Satoshi so the sampled outline is the real typeface
    const failSafe = setTimeout(go, 1200);
    if (document.fonts?.load) {
      document.fonts.load("900 64px Satoshi").then(go, go);
    } else {
      go();
    }

    let resizeTimer: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => scene && layout(), 120);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      clearTimeout(failSafe);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, [reduce]);

  return (
    <div
      role="status"
      aria-label="Loading portfolio"
      className="fixed inset-0 z-[9999] overflow-hidden select-none"
      style={{ pointerEvents: isPresent ? "auto" : "none" }}
    >
      {/* Black field fades out under the dispersing dust, revealing the hero */}
      <motion.div
        className="absolute inset-0 bg-[#030301]"
        initial={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.9, delay: 0.25, ease: "easeOut" } }}
      />
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full" />
    </div>
  );
}
